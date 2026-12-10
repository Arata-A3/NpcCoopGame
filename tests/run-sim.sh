#!/bin/sh
# 自動の対戦を回して結果を表示する: sh tests/run-sim.sh
cd "$(dirname "$0")/.."
"/c/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --disable-gpu --allow-file-access-from-files --virtual-time-budget=30000 --dump-dom "file:///$(pwd -W)/tests/sim.html" 2>/dev/null \
  | python -c "import sys,re,html;t=sys.stdin.read();m=re.search(r'<pre id=\"r\">(.*?)</pre>',t,re.S);print(html.unescape(m.group(1)) if m else t[:500])"
