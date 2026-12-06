export function matchedKeyword(text: string, keywords: string[]): string | null {
  const normalizedText = text.toLowerCase();

  for (const keyword of keywords) {
    const normalizedKeyword = keyword.trim().toLowerCase();
    if (normalizedKeyword && normalizedText.includes(normalizedKeyword)) return keyword;
  }

  return null;
}

type WebhookIdentityPayload = {
  id?: string;
  comment?: { id?: string };
  message?: { id?: string };
};

export function getWebhookEventId(
  eventType: string,
  payload: WebhookIdentityPayload,
): string | null {
  const candidate =
    eventType === "comment.received"
      ? (payload.comment?.id ?? payload.id)
      : eventType === "message.received"
        ? (payload.message?.id ?? payload.id)
        : payload.id;
  const normalized = candidate?.trim();
  return normalized || null;
}

export const MAX_WEBHOOK_BODY_BYTES = 256 * 1024;

export function isWebhookBodyTooLarge(
  contentLength: string | null,
  body?: string,
  maxBytes = MAX_WEBHOOK_BODY_BYTES,
): boolean {
  if (contentLength) {
    const declaredBytes = Number(contentLength);
    if (Number.isFinite(declaredBytes) && declaredBytes > maxBytes) return true;
  }

  return body !== undefined && new TextEncoder().encode(body).byteLength > maxBytes;
}

const SHORTCODE_IN_URL = /\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/;

/**
 * Decide se uma automação (pelo `instagram_post_id` salvo) vale para o post do evento.
 *
 * O valor salvo pode ser:
 * - "*" → qualquer post;
 * - o ID numérico (media_id) → compara com `platformPostId` do webhook;
 * - o shortcode (ex: "DAbc123") → compara com o shortcode extraído do `permalink`
 *   do post que a Zernio manda no webhook. Assim não dependemos de traduzir
 *   shortcode → media_id antes de salvar.
 */
export function postMatches(
  stored: string | null | undefined,
  post: { platformPostId?: string | null; permalink?: string | null },
): boolean {
  const target = stored?.trim();
  if (!target) return false;
  if (target === "*") return true;
  if (post.platformPostId && target === post.platformPostId) return true;
  const shortcode = post.permalink?.match(SHORTCODE_IN_URL)?.[1];
  return !!shortcode && shortcode === target;
}

type CommentAuthorPayload = {
  comment?: { author?: { id?: string; username?: string; isOwnAccount?: boolean } };
  account?: { username?: string };
};

/**
 * A Meta reenvia como `comment.received` as respostas públicas que a própria
 * conta escreve. Responder a elas por DM sempre falha (e conta como erro).
 */
export function isOwnAccountComment(payload: CommentAuthorPayload): boolean {
  const author = payload.comment?.author;
  if (!author) return false;
  if (author.isOwnAccount === true) return true;
  const own = payload.account?.username?.trim().toLowerCase();
  const from = author.username?.trim().toLowerCase();
  return !!own && !!from && own === from;
}

/** Diz se o payload clicado (quick reply ou botão postback) pertence à automação. */
export function automationHasPayload(
  automation: { quick_replies: unknown; buttons: unknown },
  payload: string,
): boolean {
  const items = [automation.quick_replies, automation.buttons].flatMap((raw) => {
    if (Array.isArray(raw)) return raw as unknown[];
    if (typeof raw !== "string") return [];
    try {
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  return items.some((item) => (item as { payload?: string } | null)?.payload === payload);
}
