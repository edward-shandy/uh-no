#!/bin/sh
# Renders every picture again: `npm run dev` in one terminal, then `sh art/render.sh http://localhost:5173/` in apps/web.
set -e
cd "$(dirname "$0")"
client=../src/client
cards=$(mktemp -d)
blend() { script=$1; shift; "${BLENDER:-blender}" -b --factory-startup --python-exit-code 1 --python "$script" -- "$@" | grep '^saved'; }

node cards.mjs "$1" "$cards"
for picture in room join bot help; do blend dolls.py $picture "$cards" "$PWD/$client/start/$picture.webp"; done
blend dolls.py people "$cards" "$PWD/$client/avatar/people.webp" 160 0.7
blend dolls.py bots "$cards" "$PWD/$client/avatar/bots.webp" 160 0.9
blend hand.py "$PWD/$client/hand"
node room_signs.mjs "$1" "$cards"
blend room.py "$cards" "$PWD/$client/board/room.webp"
node icons.mjs
