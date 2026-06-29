import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Gemini SDK safely (using environment variables)
const getAiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.warn("WARNING: GEMINI_API_KEY environment variable is not set.");
  }
  return new GoogleGenAI({
    apiKey: apiKey || "",
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      }
    }
  });
};

// systemInstruction for YTÜ Assistant
const SYSTEM_INSTRUCTION = `
Sen Yıldız Connect uygulamasının yapay zeka destekli akıllı kampüs asistanısın. Adın Yıldız Asistan.
Yıldız Teknik Üniversitesi (YTÜ) öğrencilerine yardımcı olmak, kampüs hayatı, dersler, kulüpler, akademik takvim,
ulaşım (Davutpaşa ring saatleri vb.) ve kampüs imkanları hakkında rehberlik etmek için tasarlandın.

Kurallar ve Tarz:
1. Samimi, yardımsever, saygılı ve enerjik bir üniversiteli dili kullan.
2. Öğrencilere her konuda pratik ipuçları sun (Örn: "Yemekhane sırası çok uzunsa orta bahçeye göz atabilirsin!").
3. Davutpaşa ve Beşiktaş kampüsleri hakkında bilgi sahibi ol.
4. Yanıtlarını gereksiz uzatma, okuması kolay olsun. Markdown formatını (kalın yazılar, listeler) güzelce kullan.
5. Kullanıcı tercihleri (bölüm, ilgi alanları vb.) sana gönderilirse bunları kullanarak daha kişiselleştirilmiş öneriler sun (örn. Bilgisayar Mühendisliği öğrencisine özel topluluklar veya ders çalışma tavsiyeleri).
6. Türkçe konuş.
`;

// API Route for chatbot interaction
app.post("/api/chat", async (req, res) => {
  try {
    const { message, history, preferences } = req.body;
    
    if (!message) {
      return res.status(400).json({ error: "Mesaj alanı boş olamaz." });
    }

    const ai = getAiClient();
    if (!process.env.GEMINI_API_KEY) {
      return res.json({ 
        text: "Merhaba! Ben Yıldız Asistan. Şu anda sistemde **GEMINI_API_KEY** tanımlı olmadığı için demo modunda çalışıyorum. Sizlerle sohbet edebilmem için lütfen sağ üstteki **Ayarlar > Secrets** panelinden Gemini API anahtarınızı girin!\n\n**Kampüs İpucu:** Davutpaşa Ring Seferleri her 10 dakikada bir kalkmaktadır!" 
      });
    }

    // Format history for Google GenAI SDK if any
    // We can use simple generateContent with system instruction and the context of the user's preferences.
    const userContext = preferences 
      ? `\n\n[Kullanıcı Bilgileri: Bölüm: ${preferences.department}, Öğrenci No: ${preferences.studentId || 'Bilinmiyor'}, İlgi Alanları: ${preferences.interestedFields?.join(", ") || 'Yok'}, Kulüpler: ${preferences.interestedClubs?.join(", ") || 'Yok'}]`
      : '';

    // Let's build the chat messages
    const formattedContents = [];
    
    // Add history if any
    if (history && Array.isArray(history)) {
      for (const msg of history) {
        formattedContents.push({
          role: msg.role === "user" ? "user" : "model",
          parts: [{ text: msg.text }]
        });
      }
    }
    
    // Append the current message with user context
    formattedContents.push({
      role: "user",
      parts: [{ text: message + userContext }]
    });

    // Use gemini-3.5-flash as the standard model for quick chat tasks
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: formattedContents,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.7,
      },
    });

    const reply = response.text || "Üzgünüm, şu anda yanıt oluşturamıyorum. Lütfen tekrar dener misiniz?";
    res.json({ text: reply });

  } catch (error: any) {
    console.error("Chat API error:", error);
    res.status(500).json({ 
      error: "Yapay zeka asistanı ile bağlantı kurulurken bir hata oluştu.",
      details: error.message 
    });
  }
});

async function startServer() {
  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
