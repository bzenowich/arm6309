# software/tracker - ProTracker 3.62 recreation with a Haiku-like interface
#
# ⛔ Run `check` before `bench`: the model carries its own self-tests.
ROOT := ../..
include $(ROOT)/mk/common.mk
.PHONY: check gen bench sheet video

check: ## run the Python tracker/player reference self-tests
	python3 bench/checkmod.py

gen: ## generate modtab.inc tables into CMDSDIR
	python3 bench/mkmod.py $(CMDSDIR)

bench: check ## run automated playback and UI verification benches
	sh bench/run-tracker.sh


sheet: ## record the tracker's run and make its contact sheet -> build/video/tracker/sheet.png - ALWAYS FIRST
	SHEET=1 sh video/run-video.sh
video: ## the video of the run the sheet was made from -> video/tracker.mp4 (FRESH=1 records again)
	sh video/run-video.sh
