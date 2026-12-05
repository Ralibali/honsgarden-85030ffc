// @vitest-environment node
import { readFileSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";

const source = ts.transpileModule(readFileSync("supabase/functions/reply-feedback/index.ts", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

const feedback = { id: "feedback-1", user_id: "member-1" };
const profile = { email: "member@example.test", display_name: "Medlem" };
const failure = { message: "Test failure" };

function query(data: unknown) {
  return {
    eq: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    update: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data, error: null }),
  };
}

function setup() {
  const roleQuery = query({ role: "admin" });
  const feedbackQuery = query(feedback);
  const profileQuery = query(profile);
  const notification = { insert: vi.fn().mockResolvedValue({ error: null }) };
  const tables = { user_roles: roleQuery, feedback: feedbackQuery, profiles: profileQuery, user_notifications: notification };
  const rpc = vi.fn().mockResolvedValue({ error: null });
  const client = {
    from: (table: keyof typeof tables) => tables[table],
    rpc,
    auth: { getUser: async () => ({ data: { user: { id: "test-admin" } } }) },
  };
  let handle: (request: Request) => Promise<Response>;
  const deno = {
    env: { get: (name: string) => name },
    serve: (fn: typeof handle) => { handle = fn; },
  };
  new Function("require", "Deno", "exports", "console", source)(
    () => ({ createClient: () => client }), deno, {}, { error: vi.fn() },
  );
  const submit = (message = "Tack för ditt förslag!") => handle(new Request("https://example.test/reply-feedback", {
    method: "POST",
    headers: { Authorization: "Bearer test-admin" },
    // Older clients also supplied these recipient fields. The server must derive them from the saved row.
    body: JSON.stringify({ feedback_id: feedback.id, message, user_id: "other-member", to: "other@example.test" }),
  }));
  return { submit, roleQuery, feedbackQuery, profileQuery, notification, rpc };
}

describe("feedback replies", () => {
  it("links the owner to the saved reply from both the bell and the email", async () => {
    const { submit, feedbackQuery, profileQuery, notification, rpc } = setup();
    const prefix = "a".repeat(159);
    const message = prefix + "🐔x";
    const response = await submit(message);
    const link = "/app/feedback?arende=feedback-1";
    expect(await response.json()).toEqual({ success: true, notificationCreated: true, emailStatus: "queued" });
    expect(feedbackQuery.update).toHaveBeenCalledWith(expect.objectContaining({ admin_reply: message }));
    expect(feedbackQuery.eq).toHaveBeenCalledWith("id", feedback.id);
    expect(notification.insert).toHaveBeenCalledWith(expect.objectContaining({ user_id: feedback.user_id, body: prefix + "🐔…", link }));
    expect(profileQuery.eq).toHaveBeenCalledWith("user_id", feedback.user_id);
    expect(rpc).toHaveBeenCalledWith("enqueue_email", expect.objectContaining({
      payload: expect.objectContaining({
        to: profile.email,
        html: expect.stringContaining(`href="https://honsgarden.se${link}"`),
        text: expect.stringContaining(`https://honsgarden.se${link}`),
      }),
    }));
  });

  it("saves and notifies a member without a profile email", async () => {
    const { submit, profileQuery, notification, rpc } = setup();
    profileQuery.maybeSingle.mockResolvedValue({ data: null, error: null });
    expect(await (await submit()).json()).toEqual({ success: true, notificationCreated: true, emailStatus: "unavailable" });
    expect(notification.insert).toHaveBeenCalledOnce();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("reports delivery failures without asking the admin to resend a saved reply", async () => {
    const { submit, notification, rpc } = setup();
    notification.insert.mockResolvedValue({ error: failure });
    rpc.mockResolvedValue({ error: failure });
    expect(await (await submit()).json()).toEqual({ success: true, notificationCreated: false, emailStatus: "failed" });
  });

  it("distinguishes a failed profile lookup from a missing email", async () => {
    const { submit, profileQuery, rpc } = setup();
    profileQuery.maybeSingle.mockResolvedValue({ data: null, error: failure });
    expect(await (await submit()).json()).toEqual({ success: true, notificationCreated: true, emailStatus: "failed" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("requires an admin before saving or notifying", async () => {
    const { submit, roleQuery, feedbackQuery, notification, rpc } = setup();
    roleQuery.maybeSingle.mockResolvedValue({ data: null, error: null });
    expect((await submit()).status).toBe(403);
    expect(feedbackQuery.update).not.toHaveBeenCalled();
    expect(notification.insert).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("sends nothing when the item no longer exists", async () => {
    const { submit, feedbackQuery, notification, rpc } = setup();
    feedbackQuery.maybeSingle.mockResolvedValue({ data: null, error: null });
    expect((await submit()).status).toBe(404);
    expect(notification.insert).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });
});
