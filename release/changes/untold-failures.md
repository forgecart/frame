what: A call to ForgeCart that fails and that no code catches now shows a red message for 5 seconds. Five failures have a sentence of their own, and every other one reads `An unexpected error occurred. Please try again.`
why: Such a failure went by without a word.
see: Your project has a page in `apps/dashboard/src/custom` that starts a call and does not catch its failure. To say it in your own words, catch it there.
