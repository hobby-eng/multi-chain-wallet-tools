/**
 * A turn of the browser's event loop between two pieces of a long job: the input, Cancel and the
 * messages queued meanwhile run, and the page may paint, before the next piece. The one turn of the
 * Deriver's jobs, the Viewer's Orchard batch and the Scanner's shared Orchard pass.
 *
 * It is a message posted to a channel of its own, which a background tab runs at full rate. Not a
 * timer: Chromium throttles timers in a background tab to about one a second, and to one a minute
 * after five hidden minutes, so a job that took a timer turn per key or item slowed to that rate
 * there, and a Viewer batch failed its 60-second silence limit (R68 Scanner/Viewer M-1). Not
 * requestAnimationFrame either, which stops in a background tab.
 */
export class BrowserTurn {
  /** Resolves in a task of its own: the message's, which no timer clamp or throttling delays. */
  static async yield(): Promise<void> {
    await new Promise<void>((resolve) => {
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = () => {
        // Closing one end closes the pair, so that no turn leaves a port open.
        port1.close();
        resolve();
      };
      port2.postMessage(null);
    });
  }
}
