
const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";

// --------------------------------------------------
// 1. Chat request interface
// --------------------------------------------------

export interface ChatRequest {
  question: string;
  top_k?: number;
}

// --------------------------------------------------
// 2. Source citation interface
// --------------------------------------------------

export interface SourceCitation {
  filename: string;
  page_number: number;
  similarity_score: number;
}

// --------------------------------------------------
// 3. Retrieved chunk interface
// --------------------------------------------------

export interface RetrievedChunk {
  score: number;
  chunk_id: string;
  document_id: string;
  filename: string;
  page_number: number;
  chunk_index: number;
  text: string;
  character_count: number;
}

// --------------------------------------------------
// 4. Chat response interface
// --------------------------------------------------

export interface ChatResponse {
  question: string;
  answer: string;
  sources: SourceCitation[];
  retrieved_chunks: RetrievedChunk[];
  total_results: number;
  related_questions: string[];
}

// --------------------------------------------------
// 5. Ask a question
// --------------------------------------------------

export const askQuestion = async (
  request: ChatRequest
): Promise<ChatResponse> => {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/chat/ask`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        question: request.question,
        top_k: request.top_k ?? 5,
      }),
    }
  );

  if (!response.ok) {
    const errorData = await response.json();

    throw new Error(
      errorData.detail || "Failed to get an answer."
    );
  }

  return response.json();
};
