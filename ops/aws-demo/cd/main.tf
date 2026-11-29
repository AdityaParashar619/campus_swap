terraform {
  required_version = "~> 1.14"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
}

variable "aws_account_id" {
  type        = string
  description = "ID of the existing demo AWS account."
  validation {
    condition     = can(regex("^[0-9]{12}$", var.aws_account_id))
    error_message = "Supply the reviewed 12-digit AWS account ID."
  }
}

variable "instance_id" {
  type        = string
  description = "ID of the existing CampusSwap demo instance in us-east-1."
  validation {
    condition     = can(regex("^i-[0-9a-f]{17}$", var.instance_id))
    error_message = "Supply the reviewed CampusSwap EC2 instance ID."
  }
}

variable "create_github_oidc_provider" {
  type        = bool
  default     = false
  description = "Enable only after verifying this account has no GitHub OIDC provider."
}

provider "aws" {
  region              = "us-east-1"
  allowed_account_ids = [var.aws_account_id]

  default_tags {
    tags = { Project = "CampusSwap", Environment = "synthetic-demo", ManagedBy = "Terraform" }
  }
}

locals {
  issuer        = "token.actions.githubusercontent.com"
  provider_arn  = var.create_github_oidc_provider ? aws_iam_openid_connect_provider.github[0].arn : "arn:aws:iam::${var.aws_account_id}:oidc-provider/${local.issuer}"
  deploy_code   = base64encode(replace(file("${path.module}/deploy.sh"), "\r\n", "\n"))
  executor_code = base64encode(replace(file("${path.module}/session-executor.sh"), "\r\n", "\n"))
}

resource "aws_iam_openid_connect_provider" "github" {
  count          = var.create_github_oidc_provider ? 1 : 0
  url            = "https://${local.issuer}"
  client_id_list = ["sts.amazonaws.com"]
}

resource "aws_ssm_document" "deploy" {
  name            = "CampusSwapDeployDemo"
  document_type   = "Session"
  document_format = "JSON"
  content = jsonencode({
    schemaVersion = "1.0"
    sessionType   = "NonInteractiveCommands"
    description   = "Deploy an approved CampusSwap image digest and restore its predecessor on failure."
    parameters = {
      Mode = {
        type          = "String"
        default       = "diagnostic"
        allowedValues = ["diagnostic", "deploy"]
      }
      Digest = {
        type           = "String"
        allowedPattern = "^sha256:[a-f0-9]{64}$"
      }
    }
    properties = {
      linux = {
        commands      = <<-COMMAND
          /usr/bin/bash -c 'set -o pipefail; printf "%s" "$1" | /usr/bin/base64 --decode | /usr/bin/bash -s -- "$2" "$3" "$4"' -- '${local.executor_code}' '{{ Mode }}' '{{ Digest }}' '${local.deploy_code}'
        COMMAND
        runAsElevated = true
      }
    }
  })
}

# Keep the existing Session document for operator access and teardown. The CI role cannot open it.
resource "aws_ssm_document" "release" {
  name            = "CampusSwapDeployRelease"
  document_type   = "Command"
  document_format = "JSON"
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "Run the reviewed CampusSwap faculty deployment script or its read-only probe."
    parameters = {
      Mode = {
        type              = "String"
        default           = "diagnostic"
        allowedValues     = ["diagnostic", "deploy"]
        interpolationType = "ENV_VAR"
      }
      Digest = {
        type              = "String"
        allowedPattern    = "^sha256:[a-f0-9]{64}$"
        interpolationType = "ENV_VAR"
      }
    }
    mainSteps = [{
      name         = "deployRelease"
      action       = "aws:runShellScript"
      precondition = { StringEquals = ["platformType", "Linux"] }
      inputs = {
        timeoutSeconds = "600"
        runCommand = [<<-SCRIPT
          #!/usr/bin/env bash
          set -euo pipefail
          printf "%s" "${local.executor_code}" | /usr/bin/base64 --decode |
            /usr/bin/bash -s -- "$${SSM_Mode:-}" "$${SSM_Digest:-}" "${local.deploy_code}"
        SCRIPT
        ]
      }
    }]
  })
}

resource "aws_iam_role" "deploy" {
  name = "campusswap-demo-deploy"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Action    = "sts:AssumeRoleWithWebIdentity"
      Principal = { Federated = local.provider_arn }
      Condition = {
        StringEquals = {
          "${local.issuer}:aud"           = "sts.amazonaws.com"
          "${local.issuer}:sub"           = "repo:AdityaParashar619/campus_swap:environment:campusswap-demo"
          "${local.issuer}:repository_id" = "1212916913"
          "${local.issuer}:ref"           = "refs/heads/main"
          "${local.issuer}:workflow"      = "Deploy CampusSwap demo"
          "${local.issuer}:environment"   = "campusswap-demo"
        }
      }
    }]
  })
}

resource "aws_iam_role_policy" "deploy" {
  name = "campusswap-demo-ssm"
  role = aws_iam_role.deploy.name
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid    = "SendOnlyTheReviewedDeploymentCommand"
        Effect = "Allow"
        Action = "ssm:SendCommand"
        Resource = [
          "arn:aws:ssm:us-east-1:${var.aws_account_id}:document/${aws_ssm_document.release.name}",
          "arn:aws:ec2:us-east-1:${var.aws_account_id}:instance/${var.instance_id}"
        ]
      },
      {
        Sid       = "ReadRunCommandResultsInUsEast1"
        Effect    = "Allow"
        Action    = "ssm:GetCommandInvocation"
        Resource  = "*"
        Condition = { StringEquals = { "aws:RequestedRegion" = "us-east-1" } }
      }
    ]
  })
}

output "deployment_role_arn" {
  value = aws_iam_role.deploy.arn
}
