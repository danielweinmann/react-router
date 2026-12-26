import { test, expect } from "@playwright/test";

import { PlaywrightFixture } from "./helpers/playwright-fixture.js";
import type { Fixture, AppFixture } from "./helpers/create-fixture.js";
import {
  createAppFixture,
  createFixture,
  js,
} from "./helpers/create-fixture.js";

let fixture: Fixture;
let appFixture: AppFixture;

test.beforeAll(async () => {
  fixture = await createFixture({
    files: {
      "app/routes/_index.tsx": js`
        import { redirect, useFetcher, useRevalidator } from "react-router";

        export function loader() {
          return null;
        }

        export async function action() {
          await new Promise((resolve) => setTimeout(resolve, 500));
          return redirect("/done");
        }

        export default function Index() {
          let fetcher = useFetcher();
          let revalidator = useRevalidator();
          return (
            <>
              <h1>Home</h1>
              <fetcher.Form method="post" action="/?index">
                <button>Save</button>
              </fetcher.Form>
              <button onClick={() => revalidator.revalidate()}>Refresh</button>
              <p data-fetcher>{fetcher.state}</p>
            </>
          );
        }
      `,
      "app/routes/done.tsx": js`
        export default function Done() {
          return <h1>Done</h1>;
        }
      `,
    },
  });
  appFixture = await createAppFixture(fixture);
});

test.afterAll(() => {
  appFixture.close();
});

test("follows the redirect of a fetcher action", async ({ page }) => {
  let app = new PlaywrightFixture(appFixture, page);
  await app.goto("/", true);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading")).toHaveText("Done");
});

test("follows the redirect of a fetcher action when the page revalidates while it runs", async ({
  page,
}) => {
  let app = new PlaywrightFixture(appFixture, page);
  await app.goto("/", true);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.locator("[data-fetcher]")).toHaveText("submitting");
  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(page.getByRole("heading")).toHaveText("Done");
});
