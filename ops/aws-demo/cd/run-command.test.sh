#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
scratch=$(mktemp -d)
trap 'rm -r -- "$scratch"' EXIT
digest=sha256:$(printf 'a%.0s' {1..64})
export DIGEST=$digest INSTANCE=i-0123456789abcdef0 RUNNER_TEMP=$scratch
export REAL_JQ
REAL_JQ=$(command -v jq)

# Render the document shell fixture with the same static encodings and parameter escaping.
program=$(sed -n '/runCommand = \[<<-SCRIPT/,/^[[:space:]]*SCRIPT$/p' main.tf | sed '1d;$d')
executor=$(base64 -w0 session-executor.sh)
payload=$(base64 -w0 <<'FIXTURE'
set -euo pipefail
[[ "$1" == "$DIGEST" ]]
printf 'synthetic-private-stdout\n'
printf 'synthetic-private-stderr\n' >&2
if [[ "$2" == diagnostic ]]; then
  printf 'DEPLOYMENT_DIAGNOSTIC_OK\n'
  printf 'DEPLOYMENT_DIAGNOSTIC_STDERR_OK\n' >&2
  exit 0
fi
printf 'DEPLOYMENT_ERROR=candidate\n' >&2
exit 42
FIXTURE
)
executor_placeholder='${local.executor_code}'
deploy_placeholder='${local.deploy_code}'
env_escape='$${'
env_expansion='${'
program=${program//"$executor_placeholder"/$executor}
program=${program//"$deploy_placeholder"/$payload}
program=${program//"$env_escape"/$env_expansion}
invoke() { SSM_Mode="$1" SSM_Digest="$2" bash -c "$program"; }
invoke diagnostic "$digest" >"$scratch/remote.out" 2>"$scratch/remote.err"
grep -Fxq DEPLOYMENT_DIAGNOSTIC_OK "$scratch/remote.out"
grep -Fxq DEPLOYMENT_DIAGNOSTIC_STDERR_OK "$scratch/remote.err"
grep -Fxq SESSION_REMOTE_EXIT=0 "$scratch/remote.out"
if grep -Fq synthetic-private "$scratch/remote.out" "$scratch/remote.err"; then
  echo 'Unsanitized fixture output escaped' >&2
  exit 1
fi
status=0
invoke deploy "$digest" >"$scratch/remote.out" 2>"$scratch/remote.err" || status=$?
[[ $status -eq 42 ]]
grep -Fxq SESSION_REMOTE_EXIT=42 "$scratch/remote.out"
grep -Fxq DEPLOYMENT_ERROR=candidate "$scratch/remote.err"
if grep -Fq synthetic-private "$scratch/remote.out" "$scratch/remote.err"; then
  echo 'Unsanitized fixture output escaped' >&2
  exit 1
fi
status=0
invoke diagnostic "${digest}; touch $scratch/injected" >"$scratch/remote.out" 2>"$scratch/remote.err" || status=$?
[[ $status -eq 64 && ! -e "$scratch/injected" ]]

mkdir "$scratch/bin"
export AWS_FIXTURE_DIR=$scratch
cat >"$scratch/bin/aws" <<'FIXTURE'
#!/usr/bin/env bash
set -euo pipefail
case " $* " in
  *' ssm send-command '*)
    [[ " $* " == *' --document-name CampusSwapDeployRelease --document-version 1 --instance-ids '* ]]
    while [[ "$1" != --parameters ]]; do shift; done
    "$REAL_JQ" -er '.Mode[0]' <<<"$2" >"$AWS_FIXTURE_DIR/mode"
    printf '%s\n' submit >>"$AWS_FIXTURE_DIR/submissions"
    rm -f -- "$AWS_FIXTURE_DIR/polled"
    printf '10000000-2000-3000-4000-500000000000\n'
    ;;
  *' ssm get-command-invocation '*)
    if [[ ! -f "$AWS_FIXTURE_DIR/polled" ]]; then
      touch "$AWS_FIXTURE_DIR/polled"
      printf 'An error occurred (InvocationDoesNotExist)\n' >&2
      exit 1
    fi
    if [[ $(<"$AWS_FIXTURE_DIR/mode") == diagnostic ]]; then
      printf '%s\n' '{"Status":"Success","ResponseCode":0,"StandardOutputContent":"DEPLOYMENT_DIAGNOSTIC_OK\nSESSION_REMOTE_EXIT=0\nsynthetic-private-command-output","StandardErrorContent":"DEPLOYMENT_DIAGNOSTIC_STDERR_OK\nsynthetic-private-command-error"}'
    else
      printf '%s\n' '{"Status":"Failed","ResponseCode":42,"StandardOutputContent":"SESSION_REMOTE_EXIT=42","StandardErrorContent":"DEPLOYMENT_ERROR=candidate\nsynthetic-private-command-error"}'
    fi
    ;;
  *) exit 2 ;;
esac
FIXTURE
printf '#!/usr/bin/env bash\nexit 0\n' >"$scratch/bin/sleep"
chmod 0700 "$scratch/bin/"*
export PATH="$scratch/bin:$PATH"
bash run-command.sh diagnostic >"$scratch/client.out" 2>"$scratch/client.err"
grep -Fxq RUN_COMMAND_STATUS=Success "$scratch/client.out"
grep -Fxq RUN_COMMAND_EXIT=0 "$scratch/client.out"
grep -Fxq DEPLOYMENT_DIAGNOSTIC_STDERR_OK "$scratch/client.err"
if bash run-command.sh deploy >"$scratch/client.out" 2>"$scratch/client.err"; then
  echo 'Runner accepted a failed native invocation' >&2
  exit 1
fi
grep -Fxq RUN_COMMAND_STATUS=Failed "$scratch/client.out"
grep -Fxq RUN_COMMAND_EXIT=42 "$scratch/client.out"
grep -Fxq DEPLOYMENT_ERROR=candidate "$scratch/client.err"
if grep -Fq synthetic-private "$scratch/client.out" "$scratch/client.err"; then
  echo 'Unsanitized fixture output escaped' >&2
  exit 1
fi
[[ $(wc -l <"$scratch/submissions") -eq 2 ]]
printf 'Run Command executor regression passed\n'
