import { ipcMain, IpcMainEvent } from "electron";
import { Buffer } from "buffer";
import log from "@main/logger";

const logger = log.scope("edge-tts");

class EdgeTtsHandler {
  private generate = async (
    _event: IpcMainEvent,
    params: {
      text: string;
      voice: string;
    }
  ): Promise<Buffer> => {
    const { text, voice } = params;

    if (!text) {
      throw new Error("TTS text is required");
    }

    try {
      // Dynamic import to ensure module is available
      const { MsEdgeTTS, OUTPUT_FORMAT } = await import("msedge-tts");
      
      logger.info("Generating Edge TTS audio", { 
        text: text.substring(0, 50) + "...", 
        voice: voice || "en-US-AriaNeural" 
      });
      
      const tts = new MsEdgeTTS();
      // Use WEBM Opus format
      await tts.setMetadata(
        voice || "en-US-AriaNeural",
        OUTPUT_FORMAT.WEBM_24KHZ_16BIT_MONO_OPUS
      );

      const { audioStream } = await tts.toStream(text);

      return new Promise((resolve, reject) => {
        const chunks: Buffer[] = [];
        let hasResolved = false;
        
        audioStream.on("data", (chunk: Buffer) => {
          chunks.push(chunk);
        });
        
        audioStream.on("end", () => {
          if (hasResolved) return;
          hasResolved = true;
          const buffer = Buffer.concat(chunks);
          logger.info("Edge TTS generation completed", { size: buffer.length });
          resolve(buffer);
        });
        
        audioStream.on("error", (err: Error) => {
          if (hasResolved) return;
          hasResolved = true;
          logger.error("Edge TTS stream error:", err);
          reject(err);
        });
      });
    } catch (error) {
      logger.error("Edge TTS generation failed:", error);
      throw error;
    }
  };

  register() {
    ipcMain.handle("edge-tts-generate", async (event, params) => {
      try {
        return await this.generate(event, params);
      } catch (error) {
        logger.error("IPC handler error:", error);
        throw error;
      }
    });
  }

  unregister() {
    ipcMain.removeHandler("edge-tts-generate");
  }
}

export const edgeTtsHandler = new EdgeTtsHandler();
