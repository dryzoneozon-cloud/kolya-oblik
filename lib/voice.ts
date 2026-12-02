// Розпізнавання голосу через Gemini: аудіо → текст і суми по полях.

export type VoiceResult = {
  id?: number; // номер у журналі voice_log
  transcript: string;
  fields: Partial<Record<"salary" | "tips" | "cash" | "debt" | "expenses", number>>;
};

const MONEY = ["salary", "tips", "cash", "debt", "expenses"] as const;

const DAY_PROMPT = `Це голосовий запис працівника про заробіток за день. Мова: українська, російська або суржик.
Поверни JSON:
- transcript: дослівна розшифровка сказаного мовою мовця;
- salary: зарплата / заробив / заработал за день, у гривнях;
- tips: чай / чайові / чаевые;
- cash: видали на руки / готівка / наличка / дали;
- debt: записали в борг / в долг;
- expenses: витрати / расходы / потратил.
Суми — цілі числа в гривнях: «десять з половиною тисяч» = 10500, «півтори тисячі» = 1500, «8 штук» = 8000.
Якщо суму не названо, став null. Нічого не вигадуй і не обчислюй сам.`;

const TEXT_PROMPT = `Розшифруй запис дослівно мовою мовця (українська, російська або суржик). Розстав розділові знаки. Нічого не додавай від себе. Поверни JSON з полем transcript.`;

const int = { type: "INTEGER", nullable: true };

export async function recognize(audio: string, mime: string, mode: "day" | "text"): Promise<VoiceResult> {
  // Лише для запису відеоінструкції на демо-сервері: готова відповідь без звернення до Gemini.
  if (process.env.VOICE_DEMO && process.env.NODE_ENV !== "production") {
    await new Promise((r) => setTimeout(r, 1400));
    return JSON.parse(process.env.VOICE_DEMO)[mode];
  }
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("Некоректне налаштування: голос ще не підключено (немає ключа GEMINI_API_KEY)");
  if (!/^[A-Za-z0-9+/=]+$/.test(audio) || audio.length < 2000) throw new Error("Некоректний запис: нічого не чути, спробуйте ще раз");
  if (audio.length > 6_000_000) throw new Error("Некоректний запис: задовгий, скажіть коротше");

  // iPhone пише audio/mp4, у Gemini цей контейнер називається audio/m4a.
  const type = mime.split(";")[0].replace(/^audio\/(mp4|x-m4a)$/, "audio/m4a") || "audio/webm";
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const properties = mode === "day" ? { transcript: { type: "STRING" }, ...Object.fromEntries(MONEY.map((k) => [k, int])) } : { transcript: { type: "STRING" } };

  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    signal: AbortSignal.timeout(25_000),
    body: JSON.stringify({
      contents: [{ parts: [{ text: mode === "day" ? DAY_PROMPT : TEXT_PROMPT }, { inline_data: { mime_type: type, data: audio } }] }],
      generationConfig: { temperature: 0, responseMimeType: "application/json", responseSchema: { type: "OBJECT", properties, required: ["transcript"] } },
    }),
  });
  if (!res.ok) {
    console.error("gemini", res.status, (await res.text()).slice(0, 500));
    throw new Error("gemini failed");
  }
  const body = await res.json();
  const text: string = body?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(text);
  } catch {
    console.error("gemini bad json", text.slice(0, 300));
    throw new Error("gemini bad json");
  }
  const fields: VoiceResult["fields"] = {};
  for (const k of MONEY) {
    const v = Number(data[k]);
    if (data[k] !== null && data[k] !== undefined && Number.isFinite(v) && v >= 0 && v <= 100_000_000) fields[k] = Math.round(v);
  }
  return { transcript: String(data.transcript ?? "").slice(0, 4000), fields };
}
