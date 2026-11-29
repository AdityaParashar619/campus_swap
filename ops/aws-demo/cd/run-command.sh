#!/usr/bin/env bash
set -euo pipefail
umask 077

mode=${1:-}
[[ $# -eq 1 && "$mode" =~ ^(diagnostic|deploy)$ && "$INSTANCE" =~ ^i-[a-f0-9]{17}$ && "$DIGEST" =~ ^sha256:[a-f0-9]{64}$ ]]
parameters=$(jq -cn --arg mode "$mode" --arg digest "$DIGEST" '{Mode: [$mode], Digest: [$digest]}')
scratch=$(mktemp -d "${RUNNER_TEMP:?}/campusswap-command.XXXXXXXX")
trap 'rm -f -- "$scratch/result" "$scratch/stderr"; rmdir -- "$scratch"' EXIT
aws_cli=(aws --region us-east-1 --no-cli-pager --cli-connect-timeout 10 --cli-read-timeout 20)
export AWS_MAX_ATTEMPTS=1
if ! command_id=$("${aws_cli[@]}" ssm send-command --document-name CampusSwapDeployRelease \
  --document-version 1 --instance-ids "$INSTANCE" --parameters "$parameters" --timeout-seconds 60 \
  --query Command.CommandId --output text 2>"$scratch/stderr"); then
  printf 'RUN_COMMAND_SUBMISSION_FAILED\n' >&2
  exit 1
fi
[[ "$command_id" =~ ^[a-f0-9-]{36}$ ]]
printf 'RUN_COMMAND_ID=%s\n' "$command_id"

deadline=$((SECONDS + 95))
if [[ "$mode" == deploy ]]; then deadline=$((SECONDS + 690)); fi
while ((SECONDS < deadline)); do
  if "${aws_cli[@]}" ssm get-command-invocation --command-id "$command_id" --instance-id "$INSTANCE" \
    --plugin-name deployRelease --output json >"$scratch/result" 2>"$scratch/stderr"; then
    status=$(jq -er '.Status' "$scratch/result")
    case "$status" in
      Pending|InProgress|Delayed|Cancelling) ;;
      Success|Cancelled|TimedOut|Failed) break ;;
      *) printf 'RUN_COMMAND_UNEXPECTED_STATUS\n' >&2; exit 1 ;;
    esac
  elif ! grep -Fq '(InvocationDoesNotExist)' "$scratch/stderr"; then
    printf 'RUN_COMMAND_STATUS_REQUEST_FAILED\n' >&2
    exit 1
  fi
  sleep 4
done
case "${status:-}" in
  Success|Cancelled|TimedOut|Failed) ;;
  *) printf 'RUN_COMMAND_RESULT_TIMEOUT\n' >&2; exit 1 ;;
esac
response=$(jq -er '.ResponseCode | numbers' "$scratch/result")
[[ "$response" =~ ^-?[0-9]{1,3}$ ]]
printf 'RUN_COMMAND_STATUS=%s\nRUN_COMMAND_EXIT=%s\n' "$status" "$response"

# Report only the executor's fixed vocabulary, even if the API returns other text.
pattern='DEPLOYMENT_(SUCCEEDED|UNCHANGED|FAILED|BUSY|ROLLED_BACK|ROLLBACK_FAILED|DIAGNOSTIC_OK|DIAGNOSTIC_STDERR_OK|ERROR=(arguments|diagnostic|filesystem|preflight|candidate|activation))|SESSION_(EXECUTOR_STARTED|EXECUTOR_ERROR=(arguments|temporary_storage)|STDOUT_REDACTED|STDERR_REDACTED|REMOTE_EXIT=[0-9]{1,3})'
stdout=$(jq -r '.StandardOutputContent // ""' "$scratch/result" | tr -d '\r' | grep -Ex "$pattern" || true)
stderr=$(jq -r '.StandardErrorContent // ""' "$scratch/result" | tr -d '\r' | grep -Ex "$pattern" || true)
printf '%s\n' "$stdout"
printf '%s\n' "$stderr" >&2
[[ "$status" == Success && "$response" == 0 ]]
grep -Fxq SESSION_REMOTE_EXIT=0 <<<"$stdout"
if [[ "$mode" == diagnostic ]]; then
  grep -Fxq DEPLOYMENT_DIAGNOSTIC_OK <<<"$stdout"
  grep -Fxq DEPLOYMENT_DIAGNOSTIC_STDERR_OK <<<"$stderr"
else
  grep -Exq 'DEPLOYMENT_(SUCCEEDED|UNCHANGED)' <<<"$stdout"
  if grep -Exq 'DEPLOYMENT_(FAILED|BUSY|ROLLED_BACK|ROLLBACK_FAILED)' <<<"$stdout"; then exit 1; fi
fi
