#!/bin/sh
# Linux: liga o Jarvis em segundo plano e abre a janela dele.
cd "$(dirname "$0")" && nohup python3 jarvis.py >/dev/null 2>&1 &
