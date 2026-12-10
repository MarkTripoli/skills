// Tiny SDK for the Widgets API.
export class WidgetsClient {
  /**
   * @param {object} opts
   * @param {string} opts.apiKey  Required. Sent as the X-Api-Key header.
   * @param {number} [opts.timeoutMs=5000]
   */
  constructor({ apiKey, timeoutMs = 5000 }) {
    if (!apiKey) throw new Error("apiKey is required");
    this.apiKey = apiKey;
    this.timeoutMs = timeoutMs;
  }

  /** Lists widgets. `limit` defaults to 20 and is capped at 100. */
  async listWidgets({ limit = 20 } = {}) {
    return this.#get(`/v2/widgets?limit=${Math.min(limit, 100)}`);
  }

  /** Throws WidgetNotFoundError when the id does not exist. */
  async getWidget(id) {
    return this.#get(`/v2/widgets/${encodeURIComponent(id)}`);
  }

  async #get(path) { /* network call omitted */ }
}
export class WidgetNotFoundError extends Error {}
