# Demo site: what to read after Reset Demo Data

Before a demo, sign in as the admin and press **Reset Demo Data**. Then read
these numbers to know the site is clean:

| What | Number |
| --- | --- |
| Ideas | 40 |
| Components with at least one idea | 6 of 6 |
| Overlap groups | 3 |
| Ideas marked high impact | 6 |
| Ideas already decided (approved or rejected) | 17 |
| Cleared ideas with a next step, an owner and a date | 8 |
| Cleared ideas still waiting for a next step | 3 |

If all seven match, the site is ready.

## If it does not match

1. Reload the page once, signed in as the admin.
2. Read the numbers again.

If they still do not match, press Reset Demo Data once more and repeat the two
steps above.

## Where these numbers come from

`lib/demoResetCount.test.ts` works them out from the sample ideas and the demo
site's settings. If the sample ideas are changed on purpose, that test and this
page must be changed together.
