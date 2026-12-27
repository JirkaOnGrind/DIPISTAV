import { useEffect, useState } from "react";
import { mailDocument, safeMailUrl } from "@/lib/mail-content";

export function MailMessageBody({
  body,
  html,
  spam = false,
}: {
  body: string;
  html?: string;
  spam?: boolean;
}) {
  const [document, setDocument] = useState("");
  const [textOnly, setTextOnly] = useState(false);
  useEffect(() => {
    setDocument(html && !spam ? mailDocument(html) : "");
    setTextOnly(false);
  }, [html, spam]);

  if (spam) return <p className="mailbox-body">{body || "Zpráva neobsahuje čitelný text."}</p>;

  return (
    <div className="mailbox-message-body">
      {document && (
        <button
          className="mailbox-format-toggle"
          type="button"
          onClick={() => setTextOnly(!textOnly)}
        >
          {textOnly ? "Zobrazit formátovaný e-mail" : "Zobrazit prostý text"}
        </button>
      )}
      {document && !textOnly ? (
        <>
          <p className="admin-hint">
            Vzdálené obrázky jsou blokované. Odkazy se otevírají v nové kartě.
          </p>
          <iframe
            title="Obsah e-mailu"
            className="mailbox-html"
            sandbox="allow-popups allow-popups-to-escape-sandbox"
            referrerPolicy="no-referrer"
            srcDoc={document}
          />
        </>
      ) : (
        <p className="mailbox-body">
          {body
            ? body.split(/((?:https?:\/\/|mailto:)[^\s<>"']+)/gi).map((part, index) => {
                const candidate = part.replace(/[),.;!?]+$/, "");
                const url = safeMailUrl(candidate);
                return url ? (
                  <span key={index}>
                    <a href={url} target="_blank" rel="noopener noreferrer">
                      {candidate}
                    </a>
                    {part.slice(candidate.length)}
                  </span>
                ) : (
                  part
                );
              })
            : "Zpráva neobsahuje čitelný text. Prohlédněte přílohy nebo ji otevřete ve webmailu."}
        </p>
      )}
    </div>
  );
}
