import { useState, type FormEvent } from "react";
import type fixture from "./theme.json";
import envelope from "./preview.json";

export type PreviewItems = typeof fixture.products;
const theme = envelope.theme;
const bytes = (base64:string) => Uint8Array.from(atob(base64), c => c.charCodeAt(0));

// Local demo only. Never send or persist the code, key or decrypted catalog.
// The live API remains the only source of real stock, prices and orders.
async function openPreview(code:string):Promise<PreviewItems> {
  const encoder = new TextEncoder();
  const material = await crypto.subtle.importKey("raw", encoder.encode(code), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey({
    name:"PBKDF2", hash:"SHA-256", salt:bytes(envelope.salt), iterations:envelope.iterations
  }, material, {name:"AES-GCM", length:256}, false, ["decrypt"]);
  const clear = await crypto.subtle.decrypt({
    name:"AES-GCM", iv:bytes(envelope.iv), additionalData:encoder.encode(theme.channel)
  }, key, bytes(envelope.sealed));
  return JSON.parse(new TextDecoder().decode(clear));
}

export function PreviewAccess({onUnlock}:{onUnlock:(items:PreviewItems)=>void}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const field = event.currentTarget.querySelector("input");
    if (!field) return;
    if (!globalThis.crypto?.subtle) {
      setMessage("Öppna länken med https i en uppdaterad webbläsare.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const items = await openPreview(field.value.trim());
      field.value = "";
      onUnlock(items);
    } catch {
      field.value = "";
      setBusy(false);
      setMessage("Fel butikskod. Försök igen.");
      field.focus();
    }
  }
  return <form className="preview-entry" onSubmit={submit} autoComplete="off">
    <p>Har du en kod kan du titta runt och prova kassan. Inga köp genomförs.</p>
    <label htmlFor="preview-code">Butikskod</label>
    <input required id="preview-code" type="password" maxLength={128} autoComplete="off"
      autoCapitalize="none" spellCheck={false} readOnly={busy} onInput={()=>setMessage("")}
      aria-invalid={!!message} aria-describedby={message?"preview-message":undefined}/>
    {message&&<span id="preview-message" role="alert">{message}</span>}
    <button className="primary" type="submit" disabled={busy}>{busy?"Kontrollerar …":"Visa butiken"}</button>
  </form>;
}
