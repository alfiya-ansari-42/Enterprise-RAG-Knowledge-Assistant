
const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";

// --------------------------------------------------
// 1. Topic interfaces
// --------------------------------------------------

export interface SuggestedQuestion {
  question: string;
}

export interface DocumentTopic {
  topic_id: string;
  title: string;
  description: string;
  page_numbers: number[];
  suggested_questions: string[];
}

// --------------------------------------------------
// 2. Document metadata interface
// --------------------------------------------------

export interface DocumentMetadata {
  document_id: string;
  filename: string;
  page_count: number;
  total_characters: number;
  pages_with_text: number;
  extraction_status: string;
  file_size: number;
  uploaded_at: string;

  // AI topic discovery information
  topic_discovery_status?: "completed" | "failed" | "processing";
  document_summary?: string;
  topics?: DocumentTopic[];
  total_topics?: number;
}

// --------------------------------------------------
// 3. Uploaded document interface
// --------------------------------------------------

export interface UploadedDocument extends DocumentMetadata {
  pages: {
    page_number: number;
    text: string;
    character_count: number;
  }[];
}

// --------------------------------------------------
// 4. Upload response interface
// --------------------------------------------------

export interface UploadResponse {
  success: boolean;
  message: string;
  document: UploadedDocument;
}

// --------------------------------------------------
// 5. Document list response interface
// --------------------------------------------------

export interface DocumentListResponse {
  success: boolean;
  total_documents: number;
  documents: DocumentMetadata[];
}

// --------------------------------------------------
// 6. Document details interface
// --------------------------------------------------

export interface DocumentDetails extends DocumentMetadata {
  document_summary: string;
  topics: DocumentTopic[];
  total_topics: number;
}

// --------------------------------------------------
// 7. Delete response interface
// --------------------------------------------------

export interface DeleteDocumentResponse {
  success: boolean;
  message: string;
  document_id: string;
  filename: string;
}

// --------------------------------------------------
// 8. Authentication headers
// --------------------------------------------------

const getAuthHeaders = (): Record<string, string> => {
  const token = sessionStorage.getItem("rag_access_token");

  if (!token) {
    throw new Error("Authentication required. Please sign in again.");
  }

  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
  };
};

// --------------------------------------------------
// 9. Handle API errors
// --------------------------------------------------

const handleApiError = async (
  response: Response,
  defaultMessage: string
): Promise<never> => {
  let errorMessage = defaultMessage;

  try {
    const errorData = await response.json();
    errorMessage = errorData.detail || defaultMessage;
  } catch {
    // Keep the default error message.
  }

  if (response.status === 401) {
    sessionStorage.removeItem("rag_access_token");
    sessionStorage.removeItem("rag_user_name");

    throw new Error(
      "Your session has expired. Please refresh the page and sign in again."
    );
  }

  throw new Error(errorMessage);
};

// --------------------------------------------------
// 10. Upload a PDF document
// --------------------------------------------------

export const uploadDocument = async (
  file: File
): Promise<UploadResponse> => {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch(
    `${API_BASE_URL}/api/v1/documents/upload`,
    {
      method: "POST",
      headers: getAuthHeaders(),
      body: formData,
    }
  );

  if (!response.ok) {
    await handleApiError(response, "Failed to upload document.");
  }

  return response.json();
};

// --------------------------------------------------
// 11. Retrieve all uploaded documents
// --------------------------------------------------

export const getDocuments =
  async (): Promise<DocumentListResponse> => {
    const response = await fetch(
      `${API_BASE_URL}/api/v1/documents/`,
      {
        method: "GET",
        headers: getAuthHeaders(),
      }
    );

    if (!response.ok) {
      await handleApiError(
        response,
        "Failed to retrieve documents."
      );
    }

    return response.json();
  };

// --------------------------------------------------
// 12. Retrieve a document and its discovered topics
// --------------------------------------------------

export const getDocumentDetails = async (
  documentId: string
): Promise<DocumentDetails> => {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/documents/${encodeURIComponent(documentId)}`,
    {
      method: "GET",
      headers: getAuthHeaders(),
    }
  );

  if (!response.ok) {
    await handleApiError(
      response,
      "Failed to retrieve document details."
    );
  }

  const data = await response.json();

  // Supports either a direct document response or
  // a response wrapped inside { document: ... }.
  const document = data.document ?? data;

  return {
    ...document,
    topics: document.topics ?? [],
    total_topics: document.total_topics ?? 0,
    document_summary: document.document_summary ?? "",
  };
};

// --------------------------------------------------
// 13. Delete a document
// --------------------------------------------------

export const deleteDocument = async (
  documentId: string
): Promise<DeleteDocumentResponse> => {
  const response = await fetch(
    `${API_BASE_URL}/api/v1/documents/${encodeURIComponent(documentId)}`,
    {
      method: "DELETE",
      headers: getAuthHeaders(),
    }
  );

  if (!response.ok) {
    await handleApiError(
      response,
      "Failed to delete document."
    );
  }

  return response.json();
};
