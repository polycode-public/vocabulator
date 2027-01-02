#!/bin/bash
# Lets the deploy workflow of polycode-public/vocabulator deploy to AWS. A person runs it one time on a laptop.
# It works in bash 3.2, because macOS has that.
set -euo pipefail

ACCOUNT=687443513271
PROFILE=polycode-sandbox
REPOSITORY=polycode-public/vocabulator
ROLE=vocabulator-deploy
HOME_REGION=eu-west-2
CERTIFICATE_REGION=us-east-1
OIDC_HOST=token.actions.githubusercontent.com
AUDIENCE=sts.amazonaws.com
BUDGET=vocabulator-monthly
VARIABLE=AWS_DEPLOY_ROLE_ARN
ROLE_ARN="arn:aws:iam::$ACCOUNT:role/$ROLE"
NOTIFICATION='{"NotificationType":"ACTUAL","ComparisonOperator":"GREATER_THAN","Threshold":80,"ThresholdType":"PERCENTAGE"}'

usage() {
  cat <<'TEXT'
Usage: source/infra/setup.sh --budget-mail <address> [--dry-run] [--immutable-subject]

  --budget-mail <address>  Who gets the mail when the month's cost passes 80% of the budget.
  --dry-run                Read everything, print each write, and write nothing.
  --immutable-subject      Trust the subject with the numbers of the owner and the repository in it.
                           The program says when GitHub sends that form.
TEXT
}

stop() { printf 'Stopped: %s\n' "$1" >&2; exit 1; }
say() { printf '%s\n' "$1"; }

dry_run=no immutable=no mail=
while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) dry_run=yes ;;
    --immutable-subject) immutable=yes ;;
    --budget-mail) [ $# -gt 1 ] || stop '--budget-mail needs an address.'; mail=$2; shift ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; stop "$1 is not an option." ;;
  esac
  shift
done
[ -n "$mail" ] || { usage >&2; stop '--budget-mail is missing.'; }
[[ $mail =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+$ ]] || stop '--budget-mail is not a mail address.'

here=$(cd "$(dirname "$0")" && pwd)
cd "$here"
# The cdk of this folder is used when there is no other on the PATH.
PATH="$PATH:$here/node_modules/.bin"
for tool in node aws gh cdk; do
  command -v "$tool" >/dev/null || stop "$tool is not on the PATH. For cdk, run: npm --prefix source/infra ci"
done
# Keys in the environment must not take the place of the profile.
unset AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN
export AWS_PAGER=

errors=$(mktemp)
trap 'rm -f "$errors"' EXIT

# ---------- helpers ----------

# Prints the value of a JavaScript expression on d, the JSON of stdin. Nothing on stdin is an empty object.
pick() {
  node -e '
    const d = JSON.parse(require("node:fs").readFileSync(0, "utf8").trim() || "{}");
    const v = new Function("d", "a", "return " + process.argv[1])(d, process.argv.slice(2));
    if (v !== undefined && v !== null) console.log(typeof v === "string" ? v : JSON.stringify(v));' "$@"
}

# Is the meaning of two policy documents the same? AWS can give back a list of one as a single value.
same() {
  node -e '
    const plain = v => Array.isArray(v) ? (v.length === 1 ? plain(v[0]) : v.map(plain).map(x => JSON.stringify(x)).sort())
      : v && typeof v === "object" ? Object.keys(v).sort().map(k => [k, plain(v[k])]) : v;
    const [a, b] = process.argv.slice(1).map(x => JSON.stringify(plain(JSON.parse(x || "null"))));
    process.exit(a === b ? 0 : 1);' "$1" "$2"
}

# Runs a read and puts its answer in $answer. The first argument is the error that means "it is not there": the answer is
# then empty. Any other error stops the program.
answer=
read_or_none() {
  local none=$1; shift
  if answer=$("$@" 2>"$errors"); then return 0; fi
  answer=
  grep -q -- "$none" "$errors" && return 0
  cat "$errors" >&2
  stop "this read failed: $*"
}
aws_as() { aws "$@" --profile "$PROFILE" --output json; }

# Prints a command so that a person can copy it.
show() {
  local word line=
  for word in "$@"; do
    case "$word" in
      ''|*[!A-Za-z0-9_./:=@,+-]*) word="'$(printf '%s' "$word" | sed "s/'/'\\\\''/g")'" ;;
    esac
    line="$line $word"
  done
  printf '%s\n' "${line# }"
}

writes=0
write() {
  writes=$((writes + 1))
  if [ "$dry_run" = yes ]; then printf 'would run: '; show "$@"; return 0; fi
  printf 'run: '; show "$@"
  "$@" || stop 'this write failed. Correct the cause and run the program again: it leaves alone what is right already.'
}
write_aws() { write aws "$@" --profile "$PROFILE"; }

# ---------- reads ----------

if ! answer=$(aws_as sts get-caller-identity 2>"$errors"); then
  cat "$errors" >&2
  say 'Sign in, then run this program again:'
  say '  aws sso login --sso-session polycode'
  stop "nobody is signed in for the profile $PROFILE."
fi
account=$(printf '%s' "$answer" | pick 'd.Account')
[ "$account" = "$ACCOUNT" ] || stop "the profile $PROFILE is for the account $account, and this program is for $ACCOUNT."
say "Account: $account"

# GitHub: the sign-in, the form of the subject and the variable.
answer=$(gh api "repos/$REPOSITORY/actions/oidc/customization/sub" 2>"$errors") || { cat "$errors" >&2; stop "gh cannot read $REPOSITORY. Run: gh auth login"; }
[ "$(printf '%s' "$answer" | pick 'd.use_default !== false')" = true ] || stop "$REPOSITORY has its own form of the OIDC subject, and the trust of the role does not match it."
trust=$(pick 'd' < iam/trust.json)
subject_start=$(printf '%s' "$answer" | pick 'd.sub_claim_prefix || (d.use_immutable_subject ? "unknown" : "")')
if [ -n "$subject_start" ] && [ "$subject_start" != "repo:$REPOSITORY" ]; then
  [[ $subject_start =~ ^repo:${REPOSITORY%/*}@[0-9]+/${REPOSITORY#*/}@[0-9]+$ ]] || stop "GitHub starts the subject with $subject_start, and this program does not know that form."
  if [ "$immutable" = no ]; then
    say "GitHub sends this subject for main: $subject_start:ref:refs/heads/main"
    say "iam/trust.json trusts this one: repo:$REPOSITORY:ref:refs/heads/main"
    stop 'the workflow could not take the role. To trust the subject that GitHub sends, and no other, add --immutable-subject.'
  fi
  trust=$(printf '%s' "$trust" | pick '(d.Statement[0].Condition.StringEquals[a[0]] = a[1], d)' "$OIDC_HOST:sub" "$subject_start:ref:refs/heads/main")
elif [ "$immutable" = yes ]; then
  stop 'GitHub does not send the immutable subject for this repository. Leave out --immutable-subject.'
fi
answer=$(gh variable list -R "$REPOSITORY" --json name,value 2>"$errors") || { cat "$errors" >&2; stop "gh cannot read the variables of $REPOSITORY."; }
variable_now=$(printf '%s' "$answer" | pick '((d.length ? d : []).find(v => v.name === a[0]) || {}).value' "$VARIABLE")

# The OIDC provider. Other projects use it.
provider_arn="arn:aws:iam::$ACCOUNT:oidc-provider/$OIDC_HOST"
read_or_none NoSuchEntity aws_as iam get-open-id-connect-provider --open-id-connect-provider-arn "$provider_arn"
provider=$answer
if [ -n "$provider" ] && [ "$(printf '%s' "$provider" | pick '(d.ClientIDList || []).includes(a[0])' "$AUDIENCE")" != true ]; then
  stop "the OIDC provider does not have the audience $AUDIENCE. This program never changes it, because other projects use it."
fi

# The CDK bootstrap.
has_bootstrap() {
  read_or_none 'does not exist' aws_as cloudformation describe-stacks --stack-name CDKToolkit --region "$1"
  [ -n "$answer" ] || return 1
  local status; status=$(printf '%s' "$answer" | pick 'd.Stacks[0].StackStatus')
  case "$status" in
    CREATE_COMPLETE|UPDATE_COMPLETE|UPDATE_ROLLBACK_COMPLETE) return 0 ;;
    *) stop "the stack CDKToolkit in $1 is in the state $status." ;;
  esac
}
execution_policies() {
  local role="cdk-hnb659fds-cfn-exec-role-$ACCOUNT-$1" attached
  read_or_none NoSuchEntity aws_as iam list-attached-role-policies --role-name "$role"
  attached=$(printf '%s' "$answer" | pick '(d.AttachedPolicies || []).map(p => p.PolicyArn).join(", ")')
  read_or_none NoSuchEntity aws_as iam list-role-policies --role-name "$role"
  say "The execution role of $1 has: ${attached:-no attached policy}; in the role itself: $(printf '%s' "$answer" | pick '(d.PolicyNames || []).join(", ") || "none"')"
}
has_bootstrap "$HOME_REGION" || stop "$HOME_REGION has no CDK bootstrap, and this account is expected to have it. To make it, run: cdk bootstrap aws://$ACCOUNT/$HOME_REGION --profile $PROFILE"
execution_policies "$HOME_REGION"
if has_bootstrap "$CERTIFICATE_REGION"; then
  bootstrap=yes
  execution_policies "$CERTIFICATE_REGION"
else
  bootstrap=no
  say "$CERTIFICATE_REGION has no CDK bootstrap."
fi

# The role.
policy=$(pick 'd' < iam/policy.json)
trust_now= policy_now= tags_right=no
read_or_none NoSuchEntity aws_as iam get-role --role-name "$ROLE"
role=$answer
if [ -n "$role" ]; then
  owner=$(printf '%s' "$role" | pick '((d.Role.Tags || []).find(t => t.Key === "repository") || {}).Value')
  [ "$owner" = "$REPOSITORY" ] || stop "the role $ROLE belongs to ${owner:-nobody that its tags name}, and this program is for $REPOSITORY."
  tags_right=$(printf '%s' "$role" | pick '(d.Role.Tags || []).some(t => t.Key === "project" && t.Value === "vocabulator") ? "yes" : "no"')
  trust_now=$(printf '%s' "$role" | pick 'd.Role.AssumeRolePolicyDocument')
  read_or_none NoSuchEntity aws_as iam get-role-policy --role-name "$ROLE" --policy-name "$ROLE"
  policy_now=$(printf '%s' "$answer" | pick 'd.PolicyDocument')
  read_or_none NoSuchEntity aws_as iam list-role-policies --role-name "$ROLE"
  others=$(printf '%s' "$answer" | pick '(d.PolicyNames || []).filter(n => n !== a[0]).join(", ")' "$ROLE")
  read_or_none NoSuchEntity aws_as iam list-attached-role-policies --role-name "$ROLE"
  others="$others$(printf '%s' "$answer" | pick '(d.AttachedPolicies || []).map(p => p.PolicyArn).join(", ")')"
  [ -z "$others" ] || stop "the role $ROLE also has: $others. Remove that from the role, then run this program again."
fi

# The budget.
budget=$(pick 'd' < iam/budget.json)
budget_right=no notification_right=no subscriber_right=no
read_or_none NotFoundException aws_as budgets describe-budget --account-id "$ACCOUNT" --budget-name "$BUDGET" --region us-east-1
budget_now=$answer
if [ -n "$budget_now" ]; then
  budget_right=$(printf '%s' "$budget_now" | pick '(b => { const w = JSON.parse(a[0]), f = x => JSON.stringify(x.CostFilters || {});
    return Number(b.BudgetLimit?.Amount) === Number(w.BudgetLimit.Amount) && b.BudgetLimit.Unit === w.BudgetLimit.Unit
      && b.TimeUnit === w.TimeUnit && b.BudgetType === w.BudgetType && f(b) === f(w) ? "yes" : "no"; })(d.Budget)' "$budget")
  read_or_none NotFoundException aws_as budgets describe-notifications-for-budget --account-id "$ACCOUNT" --budget-name "$BUDGET" --region us-east-1
  # AWS leaves the type of the threshold out when it is a percentage.
  notification_right=$(printf '%s' "$answer" | pick '(w => (d.Notifications || []).map(n => ({ ThresholdType: "PERCENTAGE", ...n })).some(n => Object.keys(w).every(k => n[k] === w[k])) ? "yes" : "no")(JSON.parse(a[0]))' "$NOTIFICATION")
  if [ "$notification_right" = yes ]; then
    read_or_none NotFoundException aws_as budgets describe-subscribers-for-notification --account-id "$ACCOUNT" --budget-name "$BUDGET" --notification "$NOTIFICATION" --region us-east-1
    subscriber_right=$(printf '%s' "$answer" | pick '(d.Subscribers || []).some(s => s.SubscriptionType === "EMAIL" && s.Address === a[0]) ? "yes" : "no"' "$mail")
  fi
fi

# ---------- writes ----------

if [ -n "$provider" ]; then
  say 'The OIDC provider of GitHub is there. It stays as it is.'
else
  write_aws iam create-open-id-connect-provider --url "https://$OIDC_HOST" --client-id-list "$AUDIENCE"
fi

if [ "$bootstrap" = no ]; then
  # This is the policy that the cdk gives when nobody names one. Its name is here so that the person sees it.
  write cdk bootstrap "aws://$ACCOUNT/$CERTIFICATE_REGION" --cloudformation-execution-policies arn:aws:iam::aws:policy/AdministratorAccess --profile "$PROFILE"
  if [ "$dry_run" = no ]; then execution_policies "$CERTIFICATE_REGION"; fi
fi

if [ -z "$role" ]; then
  write_aws iam create-role --role-name "$ROLE" --assume-role-policy-document "$trust" \
    --description "The deploy workflow of $REPOSITORY" --tags Key=project,Value=vocabulator "Key=repository,Value=$REPOSITORY"
else
  if same "$trust_now" "$trust"; then say "The trust of $ROLE is right."; else
    write_aws iam update-assume-role-policy --role-name "$ROLE" --policy-document "$trust"
  fi
  if [ "$tags_right" = no ]; then write_aws iam tag-role --role-name "$ROLE" --tags Key=project,Value=vocabulator; fi
fi
if same "$policy_now" "$policy"; then say "The policy of $ROLE is right."; else
  write_aws iam put-role-policy --role-name "$ROLE" --policy-name "$ROLE" --policy-document "$policy"
fi

subscriber="{\"SubscriptionType\":\"EMAIL\",\"Address\":\"$mail\"}"
if [ -z "$budget_now" ]; then
  write_aws budgets create-budget --account-id "$ACCOUNT" --budget "$budget" \
    --notifications-with-subscribers "[{\"Notification\":$NOTIFICATION,\"Subscribers\":[$subscriber]}]" \
    --resource-tags Key=project,Value=vocabulator "Key=repository,Value=$REPOSITORY" --region us-east-1
else
  if [ "$budget_right" = yes ]; then say "The budget $BUDGET is right."; else
    write_aws budgets update-budget --account-id "$ACCOUNT" --new-budget "$budget" --region us-east-1
  fi
  if [ "$notification_right" = no ]; then
    write_aws budgets create-notification --account-id "$ACCOUNT" --budget-name "$BUDGET" --notification "$NOTIFICATION" --subscribers "[$subscriber]" --region us-east-1
  elif [ "$subscriber_right" = no ]; then
    write_aws budgets create-subscriber --account-id "$ACCOUNT" --budget-name "$BUDGET" --notification "$NOTIFICATION" --subscriber "$subscriber" --region us-east-1
  fi
fi

# An account that is not the organisation's management account cannot read this, so a refusal does not stop the program.
tag_status=
if answer=$(aws_as ce list-cost-allocation-tags --tag-keys project --region us-east-1 2>/dev/null); then
  tag_status=$(printf '%s' "$answer" | pick '((d.CostAllocationTags || []).find(t => t.TagKey === "project") || {}).Status')
fi
if [ "$tag_status" != Active ]; then
  say "A step for a person: the tag project is ${tag_status:-not known} as a cost allocation tag. The budget counts nothing until it is active."
  say 'AWS lists a tag one day after a resource has it. Then run this with a profile of the management account of the organisation:'
  say '  aws ce update-cost-allocation-tags-status --cost-allocation-tags-status TagKey=project,Status=Active --region us-east-1'
fi

# The deploy workflow starts to work when this variable is there, so it is the last write.
if [ "$variable_now" = "$ROLE_ARN" ]; then say "The variable $VARIABLE is right."; else
  write gh variable set "$VARIABLE" -R "$REPOSITORY" --body "$ROLE_ARN"
fi

if [ "$writes" = 0 ]; then say 'Everything is right already. Nothing was written.'
elif [ "$dry_run" = yes ]; then say "A dry run: $writes writes are printed above, and none ran."
else say "Done: $writes writes."; fi
