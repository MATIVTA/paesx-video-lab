#!/bin/bash
cd /workspace/video-lab/refs || exit 1
for d in */; do d=${d%/}; echo "START $d $(date +%T)"; git -C "$d" fetch --unshallow --quiet 2>&1 | tail -2; echo "DONE $d $(du -sh $d|cut -f1) $(date +%T)"; done
echo ALLFULL
