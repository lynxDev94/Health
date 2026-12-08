# Food-scan eval photos

Weighed meal photos for `evals/food_scan/cases.json` (file names are listed there). Meal photos only: nothing personal in frame, this repo is public. Weigh every part of the meal, then fill in `expected` (total kcal and protein) for the case.

**Strip the metadata before committing.** Phone photos carry EXIF data (GPS location, device). The app drops it by re-encoding in the browser, but the eval sends these files as they are, and git keeps them forever. For example: `exiftool -all= -overwrite_original *.jpg`.
