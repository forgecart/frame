import type { Page } from "@playwright/test";

/**
 * Does `act` and holds every movement of the page in the moment in which an element fits `selector`.
 *
 * `pause` alone lets a movement go on until the next drawing. One in its last moment is past its end by then: the
 * page lists it no more, a test that ends what is listed leaves it out, and who waits for its end waits for ever.
 * Given the time that it has, a movement stands at once.
 */
export async function holdMovements(
  page: Page,
  selector: string,
  act: () => Promise<unknown>,
): Promise<void> {
  const watch = await page.evaluateHandle(
    (sought) => ({
      held: new Promise<void>((told) => {
        new MutationObserver((_, observer) => {
          if (document.querySelector(sought) === null) return;
          observer.disconnect();
          for (const movement of document.getAnimations()) {
            const { currentTime } = movement;
            movement.pause();
            movement.currentTime = currentTime;
          }
          told();
        }).observe(document.body, {
          subtree: true,
          childList: true,
          attributeFilter: ["class"],
        });
      }),
    }),
    selector,
  );
  await act();
  await watch.evaluate(({ held }) => held);
}
