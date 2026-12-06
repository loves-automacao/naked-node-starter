import { describe, expect, it } from "vitest";
import {
  automationHasPayload,
  getWebhookEventId,
  isOwnAccountComment,
  isWebhookBodyTooLarge,
  matchedKeyword,
  postMatches,
} from "./webhook-rules";

describe("matchedKeyword", () => {
  it("encontra palavras sem diferenciar maiúsculas e minúsculas", () => {
    expect(matchedKeyword("EU QUERO participar", ["quero", "sorteio"])).toBe("quero");
  });

  it("preserva o valor original da palavra encontrada", () => {
    expect(matchedKeyword("quero o material", ["  Quero  "])).toBe("  Quero  ");
  });

  it("ignora palavras vazias e retorna null quando não há correspondência", () => {
    expect(matchedKeyword("mensagem", ["", "   ", "sorteio"])).toBeNull();
    expect(matchedKeyword("mensagem", [])).toBeNull();
  });
});

describe("getWebhookEventId", () => {
  it("prioriza o ID estável do comentário em reentregas", () => {
    expect(
      getWebhookEventId("comment.received", {
        id: "delivery-attempt-2",
        comment: { id: "comment-123" },
      }),
    ).toBe("comment-123");
  });

  it("prioriza o ID da mensagem em eventos de DM", () => {
    expect(
      getWebhookEventId("message.received", {
        id: "envelope-456",
        message: { id: "message-123" },
      }),
    ).toBe("message-123");
  });

  it("usa o ID do envelope para outros eventos e aceita eventos sem ID", () => {
    expect(getWebhookEventId("account.updated", { id: "envelope-123" })).toBe("envelope-123");
    expect(getWebhookEventId("unknown", {})).toBeNull();
    expect(getWebhookEventId("unknown", { id: "   " })).toBeNull();
  });
});

describe("isWebhookBodyTooLarge", () => {
  it("rejeita content-length e conteúdo acima do limite", () => {
    expect(isWebhookBodyTooLarge("11", undefined, 10)).toBe(true);
    expect(isWebhookBodyTooLarge(null, "áááááá", 10)).toBe(true);
  });

  it("aceita conteúdo dentro do limite e ignora header inválido", () => {
    expect(isWebhookBodyTooLarge("10", undefined, 10)).toBe(false);
    expect(isWebhookBodyTooLarge("unknown", "ok", 10)).toBe(false);
  });
});

describe("postMatches", () => {
  const post = {
    platformPostId: "17931201761893324",
    permalink: "https://www.instagram.com/reel/DAbc_12-x/",
  };

  it("aceita wildcard, media_id e shortcode do permalink", () => {
    expect(postMatches("*", post)).toBe(true);
    expect(postMatches("17931201761893324", post)).toBe(true);
    expect(postMatches("DAbc_12-x", post)).toBe(true);
    expect(postMatches(" DAbc_12-x ", post)).toBe(true);
  });

  it("rejeita outro post, shortcode com caixa diferente e valor vazio", () => {
    expect(postMatches("17931201761890000", post)).toBe(false);
    expect(postMatches("dabc_12-x", post)).toBe(false);
    expect(postMatches("", post)).toBe(false);
    expect(postMatches("DAbc_12-x", { platformPostId: "1", permalink: null })).toBe(false);
  });
});

describe("isOwnAccountComment", () => {
  it("usa isOwnAccount quando a Zernio informa", () => {
    expect(isOwnAccountComment({ comment: { author: { isOwnAccount: true } } })).toBe(true);
  });

  it("compara o username do autor com a conta conectada", () => {
    expect(
      isOwnAccountComment({
        comment: { author: { username: "MinhaLoja" } },
        account: { username: "minhaloja" },
      }),
    ).toBe(true);
    expect(
      isOwnAccountComment({
        comment: { author: { username: "cliente" } },
        account: { username: "minhaloja" },
      }),
    ).toBe(false);
  });
});

describe("automationHasPayload", () => {
  it("encontra o payload em quick replies, botões ou JSON salvo como texto", () => {
    expect(
      automationHasPayload({ quick_replies: [{ payload: "QR_A" }], buttons: [] }, "QR_A"),
    ).toBe(true);
    expect(
      automationHasPayload({ quick_replies: [], buttons: '[{"payload":"BTN_B"}]' }, "BTN_B"),
    ).toBe(true);
    expect(automationHasPayload({ quick_replies: null, buttons: "invalido" }, "X")).toBe(false);
  });
});
