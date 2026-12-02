#!/bin/zsh
# usage: pool.sh models|chapters <parallel> id...   — true job pool via xargs -P
KIND=$1; PAR=$2; shift 2
printf '%s\n' "$@" | xargs -P "$PAR" -I{} "${0:A:h}/run.sh" "$KIND" {}
