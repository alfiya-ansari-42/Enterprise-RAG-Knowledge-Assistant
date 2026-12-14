
import { useState, type FormEvent } from 'react';
import {
  askQuestion,
  type ChatResponse,
} from '../../services/chatService';

export default function ChatWindow() {
  const [question, setQuestion] = useState('');
  const [response, setResponse] = useState<ChatResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Submit a question to the RAG assistant.
  const submitQuestion = async (submittedQuestion: string) => {
    if (!submittedQuestion.trim() || loading) return;

    setQuestion(submittedQuestion);
    setLoading(true);
    setError('');
    setResponse(null);

    try {
      const result = await askQuestion({
        question: submittedQuestion.trim(),
        top_k: 5,
      });

      setResponse(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Something went wrong. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  // Handle normal form submission.
  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await submitQuestion(question);
  };

  // Handle clicking a related question.
  const handleRelatedQuestion = async (relatedQuestion: string) => {
    await submitQuestion(relatedQuestion);
  };

  return (
    <section className="chat-section">
      <div className="chat-heading">
        <div>
          <span className="eyebrow">ASK YOUR DOCUMENTS</span>
          <h2>Knowledge assistant</h2>
          <p>
            Ask questions and get answers grounded in your uploaded documents.
          </p>
        </div>
      </div>

      <form className="chat-form" onSubmit={handleSubmit}>
        <textarea
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="Ask something about your uploaded documents..."
          rows={3}
          maxLength={2000}
          disabled={loading}
        />

        <div className="chat-form-footer">
          <span>Answers are generated from your document library.</span>

          <button
            type="submit"
            disabled={loading || !question.trim()}
          >
            {loading ? 'Thinking...' : 'Ask question →'}
          </button>
        </div>
      </form>

      {loading && (
        <div className="chat-loading">
          Searching documents and generating your answer...
        </div>
      )}

      {error && (
        <div className="chat-error">
          {error}
        </div>
      )}

      {response && (
        <div className="chat-response">
          <div className="response-label">YOUR QUESTION</div>
          <p className="response-question">{response.question}</p>

          <div className="response-label">AI ANSWER</div>
          <div className="response-answer">{response.answer}</div>

          {/* Source citations */}
          <div className="sources-section">
            <h3>Sources ({response.sources.length})</h3>

            {response.sources.length === 0 ? (
              <p>No source documents were returned.</p>
            ) : (
              response.sources.map((source, index) => (
                <div
                  className="source-item"
                  key={`${source.filename}-${source.page_number}-${index}`}
                >
                  <div>
                    <strong>{source.filename}</strong>
                    <span>Page {source.page_number}</span>
                  </div>

                  <small>
                    Similarity: {(source.similarity_score * 100).toFixed(1)}%
                  </small>
                </div>
              ))
            )}
          </div>

          {/* Related questions */}
          {response.related_questions?.length > 0 && (
            <div className="related-questions-section">
              <div className="related-questions-heading">
                <span className="related-questions-icon">✦</span>
                <h3>Related questions</h3>
              </div>

              <p className="related-questions-description">
                You might also want to ask:
              </p>

              <div className="related-questions-list">
                {response.related_questions.map((relatedQuestion, index) => (
                  <button
                    type="button"
                    className="related-question-button"
                    key={`${relatedQuestion}-${index}`}
                    onClick={() => handleRelatedQuestion(relatedQuestion)}
                    disabled={loading}
                  >
                    <span>{relatedQuestion}</span>
                    <span className="related-question-arrow">↗</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
