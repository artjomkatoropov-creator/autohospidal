#!/usr/bin/env bash
# Runs pgTAP tests from supabase/tests/database against the LINKED (dev) project
# without Docker. Each file runs in one transaction that is always rolled back,
# so no test data is left behind. Usage: npm run test:db
set -euo pipefail
cd "$(dirname "$0")/.."

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
failed=0

for test in supabase/tests/database/*.test.sql; do
  echo "== $test"
  python3 - "$test" "$tmp/runner.sql" <<'PY'
import re, sys
src = open(sys.argv[1]).read()
tail = "select * from finish();\nrollback;\n"
if not src.endswith(tail):
    sys.exit(f"{sys.argv[1]}: must end with:\n{tail}")
body = src[:-len(tail)]
# Collect each pgTAP result into a temp table (only the last statement's
# result is returned by the remote query API).
body = body.replace(
    "select no_plan();",
    "select no_plan();\n"
    "create temp table _out (n serial, line text);\n"
    "grant all on _out to public;\n"
    "grant all on sequence _out_n_seq to public;\n"
    # Tests create their own companies: open company sign-up inside the
    # test transaction only (rolled back with everything else).
    "insert into public.platform_settings (key, value) values ('company_signup_open', 'true'::jsonb)\n"
    "  on conflict (key) do update set value = excluded.value;", 1)
body = re.sub(
    r"^select (ok|isnt|is|throws_ok|lives_ok|results_eq|is_empty|isnt_empty)\(",
    r"insert into _out (line) select \1(", body, flags=re.M)
# Report results through an error: this guarantees a full rollback.
body += """do $$
declare r text; total int; failed int;
begin
  select count(*), count(*) filter (where line like 'not ok%'),
         string_agg(line, ' | ' order by n)
    into total, failed, r from _out;
  -- Summary first: the error text may be cut off at the end.
  raise exception 'TAP_RESULTS total=% failed=% | %', total, failed, r;
end $$;
"""
open(sys.argv[2], "w").write(body)
PY
  out="$(supabase db query --remote --yes -f "$tmp/runner.sql" < /dev/null 2>&1 || true)"
  results="$(grep -o 'TAP_RESULTS.*' <<<"$out" | sed 's/^TAP_RESULTS //; s/ | /\n/g; s/\\n.*//; s/"}.*//')"
  if [[ -z "$results" ]]; then
    echo "Could not run tests:"; echo "$out" | tail -5; failed=1; continue
  fi
  echo "$results"
  if ! grep -q '^total=[1-9][0-9]* failed=0$' <<<"$results"; then failed=1; fi
done

if [[ $failed -ne 0 ]]; then echo "❌ DB tests FAILED"; exit 1; fi
echo "✅ All DB tests passed"
