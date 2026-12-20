import Link from "next/link";
import Icon from "@/components/ui/Icon";
import RichTextContent from "@/components/ui/RichTextContent";
import type { ComfortClubContent } from "../../../../cms/shared/home";

export default function ComfortClubSection({ content }: { content: ComfortClubContent }) {
  return <section className="section home-comfort-club" id="home-comfort-club" aria-labelledby="home-comfort-club-title">
    <div className="wrap home-comfort-club-inner">
      <div>
        <span className="home-comfort-club-label"><Icon name="shield" /> Comfort Club</span>
        <h2 id="home-comfort-club-title"><RichTextContent value={content.heading} /></h2>
        <p>{content.intro}</p>
      </div>
      <Link className="button orange" href="/comfort-club" data-breeze-placement="home_club">{content.buttonText} <span aria-hidden="true">↗</span></Link>
    </div>
  </section>;
}
