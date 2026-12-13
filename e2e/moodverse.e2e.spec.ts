import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("Moodverse E2E User Journeys, Security Headers, Responsive & WCAG AA", () => {
  test("Auth screen supports Sign In, Create Account, Reset Password, validation, and Privacy dialog", async ({
    page,
  }) => {
    await page.goto("/");

    // Wait for React AuthScreen hydration
    const heading = page.locator("h1");
    await expect(heading).toHaveCount(1);
    await expect(heading).toBeVisible();

    // Switch to Create Account mode and validate password mismatch handling
    await page.getByRole("tab", { name: "Create Account" }).click();
    await page.getByLabel("Full name").fill("Alex Calm");
    await page.getByLabel("Email address").fill("alex@moodverse.test");
    await page.getByLabel("Password", { exact: true }).fill("StrongPass123!");
    await page.getByLabel("Confirm password").fill("DifferentPass123!");
    await page
      .getByRole("button", { name: "Create Account" })
      .click();

    await expect(
      page.getByText("Passwords do not match. Please check and try again.")
    ).toBeVisible();

    // Switch to Reset Password mode
    await page.getByRole("tab", { name: "Sign In" }).click();
    await page.getByRole("button", { name: "Forgot password?" }).click();
    await expect(
      page.getByRole("button", { name: "Send Reset Link" })
    ).toBeVisible();

    // Open and close Privacy Policy & Wellness Terms modal via keyboard/click
    await page
      .getByRole("button", { name: "Privacy Policy & Wellness Terms" })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await page
      .getByRole("button", { name: "Close privacy and account dialog" })
      .click();
    await expect(dialog).toBeHidden();
  });

  test("Responsive viewport has zero horizontal overflow and >=44px primary touch targets", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.locator("h1")).toBeVisible();

    // Verify zero horizontal overflow on current viewport (320px / 768px / 1024px / 1440px)
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth + 1);

    // Verify visible primary interactive controls meet WCAG 2.5.5 / Apple HIG 44px touch height
    const primaryButtons = [
      page.getByRole("button", { name: /Continue with Google/i }),
      page.getByRole("button", { name: /Sign In/i }),
      page.getByRole("button", { name: /Privacy Policy & Wellness Terms/i }),
    ];

    for (const btn of primaryButtons) {
      await expect(btn).toBeVisible();
      const box = await btn.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeGreaterThanOrEqual(43.5);
    }
  });

  test("Technical SEO: SSR HTML, canonical URLs, JSON-LD, robots.txt, and sitemap.xml", async ({
    request,
  }) => {
    // Crawler-level raw HTML check (no JS execution)
    const voiceHtml = await request.get("/?module=voice");
    expect(voiceHtml.status()).toBe(200);
    const body = await voiceHtml.text();
    expect(body).toContain(
      "<title>Multilingual Human Voice Companions – Moodverse</title>"
    );
    expect(body).toContain('rel="canonical"');
    expect(body).toContain("?module=voice");
    expect(body).toContain('type="application/ld+json"');
    expect(body).toContain('data-ssr-shell="moodverse"');

    const robots = await request.get("/robots.txt");
    expect(robots.status()).toBe(200);
    expect(await robots.text()).toContain("Disallow: /api/");

    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.status()).toBe(200);
    const xml = await sitemap.text();
    expect(xml).toContain("<urlset");
    expect(xml).toContain("?module=scanner");
  });

  test("Security: Protected routes reject unauthenticated callers and emit OWASP headers", async ({
    request,
  }) => {
    const health = await request.get("/api/health");
    expect(health.status()).toBe(200);
    expect(health.headers()["x-content-type-options"]).toBe("nosniff");
    expect(health.headers()["x-frame-options"]).toBe("DENY");
    expect(health.headers()["strict-transport-security"]).toContain(
      "max-age=31536000"
    );
    expect(health.headers()["referrer-policy"]).toBe(
      "strict-origin-when-cross-origin"
    );

    const chatUnauth = await request.post("/api/aura/chat", {
      data: { messages: [{ role: "user", text: "Hello" }] },
    });
    expect(chatUnauth.status()).toBe(401);

    const adminUnauth = await request.get("/api/admin/security-status");
    expect(adminUnauth.status()).toBe(401);

    const csrfBlocked = await request.post("/api/aura/chat", {
      headers: {
        "Sec-Fetch-Site": "cross-site",
      },
      data: { messages: [{ role: "user", text: "Hello" }] },
    });
    expect(csrfBlocked.status()).toBe(403);
  });

  test("WCAG 2.1 AA accessibility scan via axe-core reports zero critical or serious issues", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.locator("h1")).toBeVisible();

    const accessibilityScanResults = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();

    const highSeverity = accessibilityScanResults.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious"
    );
    expect(highSeverity).toEqual([]);
  });

  test("Embedded relief games load without CSP or runtime page errors", async ({
    page,
  }) => {
    const gamePaths = [
      "/games/pocket-turbo.html",
      "/games/kintsugi-galaxy.html",
      "/games/mochis-cozy-meadow.html",
      "/games/chrono-origami.html",
    ];
    for (const gamePath of gamePaths) {
      const errors: string[] = [];
      const onPageError = (err: Error) => errors.push(err.message);
      page.on("pageerror", onPageError);
      const response = await page.goto(gamePath, { waitUntil: "domcontentloaded" });
      expect(response?.status()).toBe(200);
      await expect(page.locator("body")).not.toBeEmpty();
      expect(errors).toEqual([]);
      page.off("pageerror", onPageError);
    }
  });
});
