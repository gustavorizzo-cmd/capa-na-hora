#!/bin/bash
# Mac: liga o Jarvis em segundo plano e abre a janela dele.
cd "$(dirname "$0")"
if ! command -v python3 >/dev/null; then
  osascript -e 'display dialog "Instale o Python em python.org/downloads e abra o Jarvis de novo." buttons {"OK"}'
  exit 1
fi
nohup python3 jarvis.py >/dev/null 2>&1 &
