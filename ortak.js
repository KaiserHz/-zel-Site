// Ortak kod: Firebase bağlantısı ve yardımcılar. Bu dosyayı değiştirmene gerek yok.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs,
  query, orderBy, writeBatch, increment, Timestamp, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
  getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, createUserWithEmailAndPassword
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { firebaseConfig, ADMIN_UID, MAIL_DOMAIN } from "./config.js";

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
export {
  initializeApp, doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, query, orderBy,
  writeBatch, increment, Timestamp, serverTimestamp,
  getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, createUserWithEmailAndPassword,
  firebaseConfig, ADMIN_UID, MAIL_DOMAIN
};

export const $ = id => document.getElementById(id);
export const esc = t => String(t ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const emailOf = code => code.toLowerCase().trim() + "@" + MAIL_DOMAIN;
export const baseURL = () => new URL("./", location.href).href;
export const siteLink = code => baseURL() + "?c=" + code;
export const editLink = code => baseURL() + "duzenle.html?c=" + code;

// Müşterinin değiştirebildiği alanlar (kurallardaki listeyle aynı olmalı)
export const EDITABLE = ["a", "b", "start", "letter", "sign", "iT", "iQ", "iY", "iN", "hello", "fin", "fin2",
  "songName", "songChunks", "songType", "songV", "bgV", "photoCount", "v"];

export const PACKAGES = {
  klasik: { name: "Klasik", maxPhotos: 30, music: false },
  premium: { name: "Premium", maxPhotos: 200, music: true }
};

export const defaults = (a = "", b = "") => ({
  a, b, start: "", sign: b,
  letter: (a ? a + "'m,\n" : "") + "Seninle tanıştığım günden beri her şey biraz daha renkli. İyi ki varsın, iyi ki benimlesin.",
  iT: "Sana bir sürprizim var", iQ: "Hazır mısın?", iY: "Evet", iN: "Hayır",
  hello: "Sevgilim, bu site senin için", fin: "Seni seviyorum", fin2: "Bugün, yarın ve her gün.",
  songName: "", songChunks: 0, songType: "", songV: "", bgV: "", photoCount: 0, v: 1
});

export const uid = (n = 10) => {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789"; let s = "";
  const r = crypto.getRandomValues(new Uint32Array(n));
  for (let i = 0; i < n; i++) s += abc[r[i] % abc.length];
  return s;
};

// ---- Telefonda önbellek (aynı fotoğraf tekrar indirilmesin) ----
let dbP = null;
const idb = () => dbP || (dbP = new Promise((ok, bad) => {
  try { const r = indexedDB.open("ozel-site-cache", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); } catch (e) { bad(e); }
}));
const tx = (m, f) => idb().then(d => new Promise((ok, bad) => { const t = d.transaction("kv", m); const q = f(t.objectStore("kv")); t.oncomplete = () => ok(q.result); t.onerror = () => bad(t.error); }));
export const cacheGet = k => tx("readonly", s => s.get(k)).catch(() => null);
export const cachePut = (k, v) => tx("readwrite", s => s.put(v, k)).catch(() => null);

// ---- Fotoğraf küçültme: Firestore belgesi 1 MB'ı geçemez ----
const loadImg = f => new Promise((ok, bad) => { const u = URL.createObjectURL(f), im = new Image(); im.onload = () => { URL.revokeObjectURL(u); ok(im); }; im.onerror = () => { URL.revokeObjectURL(u); bad(new Error("Fotoğraf açılamadı")); }; im.src = u; });
export async function compressImage(file, maxSide = 1100, limit = 560000) {
  const im = await loadImg(file);
  let side = maxSide, q = .75;
  for (let i = 0; i < 6; i++) {
    const k = Math.min(1, side / Math.max(im.width, im.height)), c = document.createElement("canvas");
    c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
    c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
    const d = c.toDataURL("image/jpeg", q);
    if (d.length < limit) return d;
    side = Math.round(side * .85); q = Math.max(.5, q - .06);
  }
  throw new Error("Fotoğraf çok büyük");
}

// ---- Şarkı: base64 parçalara bölünür (her parça bir belge) ----
export const SONG_CHUNK = 900000;
export const SONG_MAX_BYTES = 7 * 1024 * 1024;
export async function fileToBase64(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let out = ""; const step = 32766; // 3'ün katı
  for (let i = 0; i < bytes.length; i += step) out += btoa(String.fromCharCode.apply(null, bytes.subarray(i, i + step)));
  return out;
}
export function base64ToBlob(b64, type) {
  const bin = atob(b64), arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: type || "audio/mpeg" });
}

export async function deleteAll(path) {
  const snap = await getDocs(collection(db, ...path));
  let b = writeBatch(db), n = 0;
  for (const d of snap.docs) { b.delete(d.ref); if (++n % 400 === 0) { await b.commit(); b = writeBatch(db); } }
  if (n % 400) await b.commit();
  return n;
}

export const trDate = ts => { try { const d = ts.toDate ? ts.toDate() : new Date(ts); return d.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" }); } catch (e) { return ""; } };
