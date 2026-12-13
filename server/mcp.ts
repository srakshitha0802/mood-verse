import { z } from "zod";
import type { AuthenticatedUser } from "./auth.ts";
import type { MongoStoreAdapter } from "./mongodb.ts";
import {
  OCULAR_RAG_KNOWLEDGE_BASE,
  SYNTHETIC_OCULAR_DATASET_PROVENANCE,
} from "../src/utils/ocularDataset.ts";
import {
  analyzeClinicalFacialOcularCues,
  biometricsToVector,
} from "../src/utils/ocularNeuralEngine.ts";
import { analyzeTextAssessment } from "../src/utils/textAssessmentEngine.ts";

const ocularMetricsArgSchema = z
  .object({
    earLeft: z.number().finite().min(0).max(1),
    earRight: z.number().finite().min(0).max(1),
    blinkRatePerMin: z.number().finite().min(0).max(120),
    eyeWide: z.number().finite().min(0).max(1),
    eyeSquint: z.number().finite().min(0).max(1),
    browInnerUp: z.number().finite().min(0).max(1),
    browDown: z.number().finite().min(0).max(1),
    browOuterUp: z.number().finite().min(0).max(1),
    cheekSquint: z.number().finite().min(0).max(1),
    gazeStability: z.number().finite().min(0).max(1),
    gazeDownward: z.number().finite().min(0).max(1),
    gazeAversion: z.number().finite().min(0).max(1),
    eyelidPtosis: z.number().finite().min(0).max(1),
    browAsymmetry: z.number().finite().min(0).max(1),
    smileIntensity: z.number().finite().min(0).max(1).optional(),
    frownTension: z.number().finite().min(0).max(1).optional(),
  })
  .strict();

export const mcpJsonRpcSchema = z
  .object({
    jsonrpc: z.literal("2.0"),
    id: z.union([z.string().max(100), z.number().finite(), z.null()]).optional(),
    method: z.enum([
      "initialize",
      "tools/list",
      "tools/call",
      "resources/list",
      "resources/read",
    ]),
    params: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();

function cosineSim(a: Float64Array, b: Float64Array): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom > 1e-12 ? dot / denom : 0;
}

const MCP_TOOLS = [
  {
    name: "clinical_observe_face_eyes",
    description:
      "Runs deterministic doctor-style 4-zone facial & ocular semiology observation (Upper Face AU1/AU2/AU4, Periocular AU5/AU6/AU7/AU43, Gaze/Blink, Lower Face AU12/AU15, Duchenne vs. Masked Smile, and Veraguth Omega sadness cues) using 0 LLM tokens.",
    inputSchema: {
      type: "object",
      properties: {
        biometrics: { type: "object" },
      },
      required: ["biometrics"],
    },
  },
  {
    name: "retrieve_facs_rag",
    description:
      "Retrieves Top-K closest FACS affective reference profiles from the 24-document vector RAG store using 28D cosine similarity (0 LLM tokens).",
    inputSchema: {
      type: "object",
      properties: {
        biometrics: { type: "object" },
        topK: { type: "number", minimum: 1, maximum: 5 },
      },
      required: ["biometrics"],
    },
  },
  {
    name: "analyze_text_affect",
    description:
      "Analyzes emotional valence, mixed states, and negation cues in user reflection text using the on-device TF-IDF + NRC-VAD model (0 LLM tokens).",
    inputSchema: {
      type: "object",
      properties: {
        text: { type: "string", minLength: 1, maxLength: 1500 },
      },
      required: ["text"],
    },
  },
  {
    name: "get_user_mood_summary",
    description:
      "Returns the authenticated user's recent mood check-ins and ocular scan trends from MongoDB (strictly scoped to caller UID).",
    inputSchema: {
      type: "object",
      properties: {
        limit: { type: "number", minimum: 1, maximum: 20 },
      },
    },
  },
];

const MCP_RESOURCES = [
  {
    uri: "moodverse://clinical/facs-guide",
    name: "Clinical Facial & Ocular Observation Protocol",
    mimeType: "application/json",
  },
  {
    uri: "moodverse://datasets/provenance",
    name: "Moodverse Synthetic Ocular Benchmark Provenance",
    mimeType: "application/json",
  },
];

export async function handleMcpRequest(
  rawBody: unknown,
  user: AuthenticatedUser,
  mongoStore: MongoStoreAdapter
): Promise<{ status: number; body: Record<string, unknown> }> {
  const parsed = mcpJsonRpcSchema.safeParse(rawBody);
  if (!parsed.success) {
    return {
      status: 400,
      body: {
        jsonrpc: "2.0",
        id: null,
        error: {
          code: -32600,
          message: parsed.error.issues[0]?.message || "Invalid MCP JSON-RPC request.",
        },
      },
    };
  }

  const { id = null, method, params = {} } = parsed.data;

  if (method === "initialize") {
    return {
      status: 200,
      body: {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2025-03-26",
          serverInfo: { name: "moodverse-mcp", version: "1.0.0" },
          capabilities: { tools: {}, resources: {} },
        },
      },
    };
  }

  if (method === "tools/list") {
    return {
      status: 200,
      body: {
        jsonrpc: "2.0",
        id,
        result: { tools: MCP_TOOLS },
      },
    };
  }

  if (method === "resources/list") {
    return {
      status: 200,
      body: {
        jsonrpc: "2.0",
        id,
        result: { resources: MCP_RESOURCES },
      },
    };
  }

  if (method === "resources/read") {
    const uri = typeof params.uri === "string" ? params.uri : "";
    if (uri === "moodverse://clinical/facs-guide") {
      return {
        status: 200,
        body: {
          jsonrpc: "2.0",
          id,
          result: {
            contents: [
              {
                uri,
                mimeType: "application/json",
                text: JSON.stringify({
                  joyDuchenne: "AU6 (cheek crinkle) + AU12 (lip lift) with relaxed AU4 glabella",
                  maskedSmile: "AU12 lip lift without AU6 eye crinkle + residual AU1/AU4/AU43",
                  sadnessTriad: "AU1 medial brow lift (Veraguth Omega) + M64 downward gaze + AU15",
                  stressStrain: "AU4 brow furrow + AU7 lower-lid tighten + periorbital asymmetry",
                  anxiousVigilance: "AU5 widened sclera + elevated blink rate + saccadic gaze shifts",
                  burnoutPtosis: "AU43 eyelid droop + narrowed palpebral aperture (EAR) + slowed blink",
                  disclaimer: "Observable facial/ocular cues only; never a standalone medical diagnosis.",
                }),
              },
            ],
          },
        },
      };
    }
    if (uri === "moodverse://datasets/provenance") {
      return {
        status: 200,
        body: {
          jsonrpc: "2.0",
          id,
          result: {
            contents: [
              {
                uri,
                mimeType: "application/json",
                text: JSON.stringify(SYNTHETIC_OCULAR_DATASET_PROVENANCE),
              },
            ],
          },
        },
      };
    }
    return {
      status: 404,
      body: {
        jsonrpc: "2.0",
        id,
        error: { code: -32002, message: "MCP resource not found." },
      },
    };
  }

  // method === "tools/call"
  const toolName = typeof params.name === "string" ? params.name : "";
  const toolArgs =
    params.arguments && typeof params.arguments === "object"
      ? (params.arguments as Record<string, unknown>)
      : {};

  if (toolName === "clinical_observe_face_eyes") {
    const bioCheck = ocularMetricsArgSchema.safeParse(toolArgs.biometrics);
    if (!bioCheck.success) {
      return {
        status: 400,
        body: {
          jsonrpc: "2.0",
          id,
          error: {
            code: -32602,
            message: bioCheck.error.issues[0]?.message || "Invalid ocular biometrics.",
          },
        },
      };
    }
    const assessment = analyzeClinicalFacialOcularCues(bioCheck.data);
    return {
      status: 200,
      body: {
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify(assessment) }],
          structuredContent: assessment,
        },
      },
    };
  }

  if (toolName === "retrieve_facs_rag") {
    const bioCheck = ocularMetricsArgSchema.safeParse(toolArgs.biometrics);
    if (!bioCheck.success) {
      return {
        status: 400,
        body: {
          jsonrpc: "2.0",
          id,
          error: {
            code: -32602,
            message: bioCheck.error.issues[0]?.message || "Invalid ocular biometrics.",
          },
        },
      };
    }
    const topK = Math.max(1, Math.min(5, Math.round(Number(toolArgs.topK) || 3)));
    const qVec = biometricsToVector(bioCheck.data);
    const matches = OCULAR_RAG_KNOWLEDGE_BASE.map((doc) => {
      const cos = cosineSim(qVec, biometricsToVector(doc.prototype));
      return {
        id: doc.id,
        emotion: doc.emotion,
        title: doc.title,
        source: doc.source,
        facsPattern: doc.facsPattern,
        clinicalSummary: doc.clinicalSummary,
        similarity: Math.max(12, Math.min(99, Math.round(((cos + 1) / 2) * 100))),
        rawCos: cos,
      };
    })
      .sort((a, b) => b.rawCos - a.rawCos)
      .slice(0, topK)
      .map(({ rawCos: _ignore, ...rest }) => rest);

    return {
      status: 200,
      body: {
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify({ matches }) }],
          structuredContent: { matches },
        },
      },
    };
  }

  if (toolName === "analyze_text_affect") {
    const textCheck = z.string().trim().min(1).max(1500).safeParse(toolArgs.text);
    if (!textCheck.success) {
      return {
        status: 400,
        body: {
          jsonrpc: "2.0",
          id,
          error: { code: -32602, message: "Provide 1-1500 chars of reflection text." },
        },
      };
    }
    const analysis = analyzeTextAssessment(textCheck.data);
    return {
      status: 200,
      body: {
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify(analysis) }],
          structuredContent: analysis,
        },
      },
    };
  }

  if (toolName === "get_user_mood_summary") {
    const lim = Math.max(1, Math.min(20, Math.round(Number(toolArgs.limit) || 7)));
    if (!mongoStore.isConfigured()) {
      return {
        status: 200,
        body: {
          jsonrpc: "2.0",
          id,
          result: {
            content: [
              {
                type: "text",
                text: JSON.stringify({
                  storage: "firestore-fallback",
                  moodCount: 0,
                  scanCount: 0,
                  recentMoods: [],
                }),
              },
            ],
          },
        },
      };
    }
    try {
      const [moods, scans] = await Promise.all([
        mongoStore.listMoodEntries(user.uid),
        mongoStore.listOcularScans(user.uid, lim),
      ]);
      const summary = {
        storage: "mongodb",
        moodCount: moods.length,
        scanCount: scans.length,
        recentMoods: moods.slice(0, lim).map((m) => ({
          dateLabel: m.dateLabel,
          selectedMood: m.selectedMood,
          detectedEmotion: m.detectedEmotion,
        })),
      };
      return {
        status: 200,
        body: {
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: JSON.stringify(summary) }],
            structuredContent: summary,
          },
        },
      };
    } catch {
      return {
        status: 503,
        body: {
          jsonrpc: "2.0",
          id,
          error: { code: -32000, message: "MongoDB summary temporarily unavailable." },
        },
      };
    }
  }

  return {
    status: 400,
    body: {
      jsonrpc: "2.0",
      id,
      error: { code: -32601, message: `Unknown MCP tool: ${toolName}` },
    },
  };
}
