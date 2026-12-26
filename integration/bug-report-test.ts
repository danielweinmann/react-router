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
      "app/root.tsx": js`
        import { Link, Links, Meta, Outlet, Scripts, useFetcher } from "react-router";

        export default function Root() {
          let fetcher = useFetcher();
          return (
            <html lang="en">
              <head>
                <Meta />
                <Links />
              </head>
              <body>
                <button onClick={() => fetcher.load("/message")}>Load</button>
                <Link to="/other" viewTransition>With transition</Link>
                <Link to="/other">Without transition</Link>
                <p data-fetcher>{fetcher.state} {fetcher.data ?? "nothing"}</p>
                <Outlet />
                <Scripts />
              </body>
            </html>
          );
        }
      `,
      "app/routes/_index.tsx": js`
        export default function Index() {
          return <h1>Home</h1>;
        }
      `,
      "app/routes/other.tsx": js`
        export default function Other() {
          return <h1>Other page</h1>;
        }
      `,
      "app/routes/message.tsx": js`
        export async function loader() {
          await new Promise((resolve) => setTimeout(resolve, 500));
          return "hello";
        }
      `,
    },
  });
  appFixture = await createAppFixture(fixture);
});

test.afterAll(() => {
  appFixture.close();
});

for (let link of ["Without transition", "With transition"]) {
  test(`a fetcher that settles right after a navigation stays settled: ${link}`, async ({
    page,
  }) => {
    // The browser captures the old page before it runs the update callback. Hold
    // that step for a second, as a busy device does, so the fetcher settles in it.
    await page.addInitScript(() => {
      let start = document.startViewTransition.bind(document);
      document.startViewTransition = ((update: () => Promise<void>) =>
        start(async () => {
          await new Promise((resolve) => setTimeout(resolve, 1000));
          await update();
        })) as typeof document.startViewTransition;
    });

    let app = new PlaywrightFixture(appFixture, page);
    await app.goto("/", true);
    let fetcher = page.locator("[data-fetcher]");

    await page.getByRole("button", { name: "Load" }).click();
    await expect(fetcher).toHaveText("loading nothing");
    await page.getByRole("link", { name: link, exact: true }).click();

    await expect(page.getByRole("heading")).toHaveText("Other page");
    await expect(fetcher).toHaveText("idle hello");
    await page.waitForTimeout(500);
    await expect(fetcher).toHaveText("idle hello");
  });
}
