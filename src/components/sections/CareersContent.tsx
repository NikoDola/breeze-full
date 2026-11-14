import Icon from "@/components/ui/Icon";
import PublicEmail from "@/components/ui/PublicEmail";
import { careersEmail, careersSubject } from "@/lib/careers";
import { contentItems, contentText, type ContentRecord } from "../../../cms/shared/content";

export default function CareersContent({ content }: { content: ContentRecord }) {
  const savedHeading = contentText(content, "formHeading");
  const heading = savedHeading === "Please fill out our online form for employment" ? "How to apply" : savedHeading;
  const emailHref = `mailto:${careersEmail}?subject=${encodeURIComponent(careersSubject)}`;

  return <section className="careers-section-1"><div className="careers-layout-1">
    <div className="careers-block-1">{contentItems(content, "cards").map((card, index) => {
      const tone = index % 2 === 0 ? 1 : 2;
      return <div key={contentText(card, "id")} className={`careers-card-${tone}`}>
        <span className={`careers-badge-${tone}`}><Icon name={index === 0 ? "wrench" : "star"} className={tone === 1 ? "careers-icon-1" : "careers-icon-3"} /></span>
        <h2 className={`careers-heading-${tone}`}>{contentText(card, "heading")}</h2>
        <ul className={`careers-ul-${tone}`}>{contentItems(card, "items").map(item => <li key={contentText(item, "id")} className={`careers-li-${tone}`}><Icon name="check" className={tone === 1 ? "careers-icon-2" : "careers-icon-4"} />{contentText(item, "text")}</li>)}</ul>
      </div>;
    })}</div>
    <section className="careers-application" aria-labelledby="careers-application-heading">
      <h2 id="careers-application-heading">{heading}</h2>
      <p>Interested in joining Breeze Heating &amp; Cooling? Apply by email in three simple steps.</p>
      <ol>
        <li>
          <strong>Prepare your CV or résumé.</strong>
          <p>Include your relevant experience, qualifications and contact details.</p>
        </li>
        <li>
          <strong>Use this email subject line:</strong>
          <p className="careers-application-subject">{careersSubject}</p>
        </li>
        <li>
          <strong>Send your application.</strong>
          <p>From your preferred email app or website, email <PublicEmail email={careersEmail} href={emailHref} /> with your CV or résumé attached. Include a brief introduction and your phone number in the message.</p>
        </li>
      </ol>
      <p>Thank you for your interest in joining our team.</p>
    </section>
  </div></section>;
}
