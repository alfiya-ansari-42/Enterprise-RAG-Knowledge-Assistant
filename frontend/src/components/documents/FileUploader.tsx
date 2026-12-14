
import { useRef, useState } from "react";

import {
  uploadDocument,
  type UploadedDocument,
} from "../../services/documentService";

interface FileUploaderProps {
  onUploadSuccess?: () => void;
}

function FileUploader({
  onUploadSuccess,
}: FileUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState("");
  const [document, setDocument] =
    useState<UploadedDocument | null>(null);

  const handleUpload = async (file?: File) => {
    if (!file) return;

    setError("");
    setDocument(null);

    if (file.type !== "application/pdf") {
      setError("Please select a PDF file.");
      return;
    }

    if (file.size > 20 * 1024 * 1024) {
      setError("File size must not exceed 20 MB.");
      return;
    }

    try {
      setIsUploading(true);

      const result = await uploadDocument(file);

      setDocument(result.document);

      // Notify the parent dashboard after successful upload
      onUploadSuccess?.();

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleDrop = (
    event: React.DragEvent<HTMLDivElement>
  ) => {
    event.preventDefault();
    setIsDragging(false);

    const file = event.dataTransfer.files[0];

    handleUpload(file);
  };

  return (
    <div className="upload-container">

      <div className="upload-heading">
        <h2>Upload Documents</h2>

        <p>
          Upload your PDF documents to build your AI knowledge base.
        </p>
      </div>

      <div
        className={`upload-box ${isDragging ? "dragging" : ""}`}
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
      >
        <div className="upload-icon">📄</div>

        <h3>Drag and drop your PDF here</h3>

        <p>or select a file from your computer</p>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading}
        >
          Choose PDF
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,application/pdf"
          hidden
          onChange={(event) => {
            handleUpload(event.target.files?.[0]);
            event.target.value = "";
          }}
        />

        <span className="upload-hint">
          PDF files only · Maximum size 20 MB
        </span>
      </div>

      {isUploading && (
        <div className="upload-status">
          <div className="spinner" />

          <p>
            Uploading and processing your document...
          </p>
        </div>
      )}

      {error && (
        <div className="upload-error">
          {error}
        </div>
      )}

      {document && (
        <div className="document-result">
          <h3>Document processed successfully!</h3>

          <p>
            <strong>Filename:</strong> {document.filename}
          </p>

          <p>
            <strong>Pages:</strong> {document.page_count}
          </p>

          <p>
            <strong>Extracted characters:</strong>{" "}
            {document.total_characters.toLocaleString()}
          </p>

          <p>
            <strong>Pages with text:</strong>{" "}
            {document.pages_with_text}
          </p>

          <p>
            <strong>Status:</strong>{" "}
            {document.extraction_status}
          </p>
        </div>
      )}

    </div>
  );
}

export default FileUploader;
