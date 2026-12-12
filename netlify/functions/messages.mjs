import { getStore } from "@netlify/blobs";

const json = (d, s = 200) =>
  new Response(JSON.stringify(d), { status: s, headers: { "content-type": "application/json" } });
const clean = (s, n) => String(s || "").trim().slice(0, n);

export default async (req) => {
  const store = getStore("mots");
  const msgs = (await store.get("all", { type: "json" })) || [];
  const pw = process.env.ADMIN_PASSWORD;
  const admin = !!pw && req.headers.get("x-admin-password") === pw;

  if (req.method === "GET") return json({ messages: msgs, admin });

  let b;
  try { b = await req.json(); } catch { return json({ error: "Requête invalide" }, 400); }

  if (req.method === "POST") {
    const text = clean(b.text, 600);
    if (text.length < 2) return json({ error: "Le mot est vide." }, 400);
    const entry = { id: crypto.randomUUID(), name: clean(b.name, 40), text, createdAt: Date.now() };
    if (b.parentId) {
      const p = msgs.find((m) => m.id === b.parentId);
      if (!p || !p.allowReplies) return json({ error: "Les réponses ne sont pas autorisées." }, 403);
      if (p.replies.length >= 100) return json({ error: "Trop de réponses." }, 400);
      p.replies.push(entry);
    } else {
      entry.allowReplies = !!b.allowReplies;
      entry.replies = [];
      msgs.unshift(entry);
    }
    await store.setJSON("all", msgs.slice(0, 500));
    return json({ ok: true });
  }

  if (req.method === "DELETE") {
    if (!admin) return json({ error: "Non autorisé" }, 401);
    const next = msgs
      .filter((m) => m.id !== b.id)
      .map((m) => ({ ...m, replies: m.replies.filter((r) => r.id !== b.id) }));
    await store.setJSON("all", next);
    return json({ ok: true });
  }

  return json({ error: "Méthode non permise" }, 405);
};

export const config = { path: "/api/messages" };
