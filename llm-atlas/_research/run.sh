#!/bin/zsh
# usage: run.sh models|chapters [id ...]   — runs opencode research jobs, 6 in parallel
set -u
HERE=${0:A:h}; KIND=$1; shift
MODEL=${OC_MODEL:-opencode-go/deepseek-v4.1-flash}
TSV="$HERE/$KIND.tsv"; BRIEF="$HERE/brief-${KIND%s}.md"
job() {
  local id=$1
  local line=$(awk -F'\t' -v id="$id" '$1==id' "$TSV")
  local out="$HERE/$KIND/$id.json"
  local prompt=$(python3 - "$BRIEF" "$KIND" "$out" "$line" <<'PY'
import sys
brief, kind, out, line = sys.argv[1:5]
f = line.split('\t'); s = open(brief).read()
if kind == 'models':
    keys = dict(id=f[0], name=f[1], source=f[2], hf=f[3], focus=f[4])
else:
    keys = dict(id=f[0], title=f[1], seeds=f[2])
keys['out'] = out
for k, v in keys.items(): s = s.replace('{{'+k+'}}', v)
print(s)
PY
)
  cd "$HERE/$KIND" && opencode run --auto --archived -m "$MODEL" --title "atlas-$id" "$prompt" > "$HERE/logs/$KIND-$id.log" 2>&1
  if python3 -c "import json,sys; json.load(open(sys.argv[1]))" "$out" 2>/dev/null; then echo "$id: ok"; else echo "$id: FAILED"; fi
}
ids=("$@"); [[ ${#ids} -eq 0 ]] && ids=($(awk -F'\t' 'NR>1{print $1}' "$TSV"))
running=0
for id in $ids; do
  job "$id" &
  (( running++ ))
  if (( running >= ${OC_PAR:-6} )); then wait -n 2>/dev/null || wait; (( running-- )); fi
done
wait
