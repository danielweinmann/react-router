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
        import { Link } from "react-router";

        export default function Index() {
          return (
            <>
              <h1>Home</h1>
              <Link to="/slow-chunk">Slow chunk</Link>
              <a href="/document">Document</a>
            </>
          );
        }
      `,
      "app/routes/slow-chunk.tsx": js`
        export default function SlowChunk() {
          return <h1>Slow chunk</h1>;
        }
      `,
      "app/routes/document.tsx": js`
        export async function loader() {
          await new Promise((resolve) => setTimeout(resolve, 1000));
          return null;
        }

        export default function Document() {
          return <h1>Document</h1>;
        }
      `,
    },
  });
  appFixture = await createAppFixture(fixture);
});

test.afterAll(() => {
  appFixture.close();
});

test("a document link pressed while a route module loads leads to its page", async ({
  page,
}) => {
  await page.route(/slow-chunk.*\.js/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 3000));
    await route.continue().catch(() => {});
  });
  let app = new PlaywrightFixture(appFixture, page);
  await app.goto("/", true);
  let chunk = page.waitForRequest(/slow-chunk.*\.js/);
  await page.getByRole("link", { name: "Slow chunk" }).click();
  await chunk;
  await page.getByRole("link", { name: "Document" }).click();

  await page.waitForTimeout(2500);
  await expect(page.getByRole("heading")).toHaveText("Document");
  await expect(page).toHaveURL(/\/document$/);
});
