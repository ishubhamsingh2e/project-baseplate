import type { FormEncryptionProvider } from "./types";

const DEFAULT_KEY_PASSPHRASE = "baseplate-enterprise-form-encryption-v1";
const PBKDF2_ITERATIONS = 100_000;

/**
 * Derives an AES-GCM 256-bit CryptoKey from a passphrase and salt using PBKDF2.
 */
async function deriveKey(
  passphrase: string,
  salt: Uint8Array,
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    "raw",
    enc.encode(passphrase),
    { name: "PBKDF2" },
    false,
    ["deriveKey"],
  );

  return window.crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: salt as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binaryString = window.atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Creates an AES-GCM 256-bit encryption provider using the native Web Crypto API.
 */
export function createAesGcmEncryptionProvider(
  passphrase = DEFAULT_KEY_PASSPHRASE,
): FormEncryptionProvider {
  return {
    name: "aes-256-gcm-webcrypto",

    async encrypt(data: unknown): Promise<string> {
      const plaintext = typeof data === "string" ? data : JSON.stringify(data);
      const enc = new TextEncoder();
      const encodedPlaintext = enc.encode(plaintext);

      // Generate 16-byte random salt and 12-byte random IV
      const salt = window.crypto.getRandomValues(new Uint8Array(16));
      const iv = window.crypto.getRandomValues(new Uint8Array(12));

      const key = await deriveKey(passphrase, salt);

      const ciphertextBuffer = await window.crypto.subtle.encrypt(
        {
          name: "AES-GCM",
          iv: iv as BufferSource,
        },
        key,
        encodedPlaintext,
      );

      const b64Salt = arrayBufferToBase64(salt.buffer);
      const b64Iv = arrayBufferToBase64(iv.buffer);
      const b64Ciphertext = arrayBufferToBase64(ciphertextBuffer);

      // Format: salt.iv.ciphertext
      return `enc:aes-gcm:${b64Salt}.${b64Iv}.${b64Ciphertext}`;
    },

    async decrypt(ciphertext: string): Promise<unknown> {
      if (!ciphertext.startsWith("enc:aes-gcm:")) {
        throw new Error("Invalid ciphertext format for AES-GCM provider");
      }

      const payload = ciphertext.replace("enc:aes-gcm:", "");
      const [b64Salt, b64Iv, b64Ciphertext] = payload.split(".");

      if (!b64Salt || !b64Iv || !b64Ciphertext) {
        throw new Error("Malformed encrypted token parts");
      }

      const salt = new Uint8Array(base64ToArrayBuffer(b64Salt));
      const iv = new Uint8Array(base64ToArrayBuffer(b64Iv));
      const ciphertextBuffer = base64ToArrayBuffer(b64Ciphertext);

      const key = await deriveKey(passphrase, salt);

      const decryptedBuffer = await window.crypto.subtle.decrypt(
        {
          name: "AES-GCM",
          iv: iv as BufferSource,
        },
        key,
        ciphertextBuffer,
      );

      const dec = new TextDecoder();
      const plaintext = dec.decode(decryptedBuffer);

      try {
        return JSON.parse(plaintext);
      } catch {
        return plaintext;
      }
    },
  };
}

/**
 * Default global AES-GCM provider singleton
 */
export const defaultEncryptionProvider = createAesGcmEncryptionProvider();

/**
 * Converts form data into a multipart/form-data compatible FormData instance.
 * Handles nested objects, primitives, File instances, and FileLists.
 */
export function toMultipartFormData(
  data: Record<string, any>,
  encryptedPayload?: string,
): FormData {
  const formData = new FormData();

  if (encryptedPayload) {
    formData.append("_encrypted_payload", encryptedPayload);
  }

  const appendValue = (prefix: string, value: any) => {
    if (value === null || value === undefined) {
      return;
    }

    if (value instanceof File) {
      formData.append(prefix, value, value.name);
    } else if (value instanceof FileList) {
      for (let i = 0; i < value.length; i++) {
        formData.append(`${prefix}[${i}]`, value[i], value[i].name);
      }
    } else if (Array.isArray(value)) {
      value.forEach((item, index) => {
        appendValue(`${prefix}[${index}]`, item);
      });
    } else if (typeof value === "object" && !(value instanceof Date)) {
      Object.keys(value).forEach((key) => {
        appendValue(prefix ? `${prefix}.${key}` : key, value[key]);
      });
    } else if (value instanceof Date) {
      formData.append(prefix, value.toISOString());
    } else {
      formData.append(prefix, String(value));
    }
  };

  Object.keys(data).forEach((key) => {
    appendValue(key, data[key]);
  });

  return formData;
}
