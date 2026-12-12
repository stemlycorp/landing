import type { Handle } from "@sveltejs/kit";
import { localeForPath } from "$lib/i18n/locale";

export const handle: Handle = ({ event, resolve }) =>
  resolve(event, {
    transformPageChunk: ({ html }) => html.replace("%lang%", localeForPath(event.url.pathname)),
  });
