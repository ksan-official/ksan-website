"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef } from "react";
import type { FormEvent } from "react";
import { ArrowLeft, Bookmark, ChevronRight, MapPin, ShoppingBag } from "lucide-react";
import type { LocalActivity } from "@/lib/local-activity";
import styles from "./MarketProductDetail.module.css";

type Props = {
  product: LocalActivity;
  related: LocalActivity[];
  contacting: boolean;
  onSave: () => void;
  onToggleSold: () => void;
  onMessage: (event: FormEvent<HTMLFormElement>) => void;
};

function price(product: LocalActivity) {
  return product.price === 0 ? "나눔" : `€${product.price.toLocaleString("nl-NL")}`;
}

export function MarketProductDetail({ product, related, contacting, onSave, onToggleSold, onMessage }: Props) {
  const messagesRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (contacting) messagesRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [contacting]);

  return <div className={styles.product}>
    <nav className={styles.nav} aria-label="상품 이동">
      <Link href="/pass-it-on"><ArrowLeft size={17} aria-hidden />중고거래</Link>
      <Link href="/mypage/pass-it-on">내 거래</Link>
    </nav>
    <div className={styles.overview}>
    <div className={styles.photo}>
      {product.image ? <Image src={product.image} alt={product.title} fill sizes="(max-width: 760px) calc(100vw - 44px), 600px" unoptimized priority /> : <ShoppingBag size={56} aria-label="상품 사진 없음" strokeWidth={1} />}
      <button type="button" className={styles.favorite} aria-label={product.saved ? "저장 취소" : "상품 저장"} aria-pressed={product.saved} onClick={onSave}><Bookmark size={18} strokeWidth={2} fill={product.saved ? "currentColor" : "none"} /></button>
    </div>
    <div className={styles.info}>
    <div className={styles.seller}>
      <span className={styles.avatar} aria-hidden>{product.author.slice(0, 1)}</span>
      <div><strong>{product.author}</strong><span>{product.city}</span></div>
      <span className={styles.sellerLabel}>판매자</span>
    </div>
    <article className={styles.description}>
      <h1>{product.title}</h1>
      <p className={styles.meta}>{product.category} · <time dateTime={product.createdAt}>{new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric" }).format(new Date(product.createdAt))}</time></p>
      <p className={styles.price}>{price(product)}{product.sold && <span>거래 완료</span>}</p>
      <p className={styles.body}>{product.body}</p>
      <p className={styles.stats}>{product.saved ? "관심 있는 상품" : "관심 상품으로 저장해보세요"} · 댓글 {product.replies.length}</p>
      <div className={styles.tags}><span>{product.category}</span><span>{product.sold ? "거래 완료" : "거래 가능"}</span></div>
    </article>
    <section className={styles.location} aria-label="거래 장소">
      <div><MapPin size={19} aria-hidden /><div><h2>거래 희망 지역</h2><p>{product.city}</p></div></div>
      <span>직거래</span>
    </section>
    <div className={styles.tradeBar}>
      {product.owned ? <button type="button" className={styles.contact} onClick={onToggleSold}>{product.sold ? "다시 판매하기" : "거래 완료로 변경"}</button> : <a className={styles.contact} href="#comments">댓글로 구매 문의하기</a>}
      <p>상품에 대한 질문과 구매 의사를 댓글로 남겨주세요.</p>
    </div>
    </div>
    </div>
    <section className={styles.messages} ref={messagesRef} id="comments" aria-label="상품 댓글">
      <span id="messages" className={styles.anchor} />
      <h2>댓글 <span>{product.replies.length}</span></h2>
      <p className={styles.commentLead}>판매자와 궁금한 점을 나누고 거래를 이야기해보세요.</p>
      {product.replies.length === 0 && <p className={styles.empty}>아직 댓글이 없어요. 첫 대화를 시작해보세요.</p>}
      {product.replies.map((message) => <div className={styles.message} key={message.id}><span className={styles.avatar} aria-hidden>{message.author.slice(0, 1)}</span><div><strong>{message.author}</strong>{message.author === product.author && <span className={styles.authorBadge}>판매자</span>}<p>{message.body}</p></div></div>)}
      <form onSubmit={onMessage}><label htmlFor="market-message">댓글 남기기</label><textarea id="market-message" name="body" required maxLength={1000} placeholder="상품에 대한 질문이나 구매 의사를 남겨주세요." /><div className={styles.formFooter}><p>모두가 볼 수 있는 댓글이에요. 연락처 등 개인정보는 남기지 마세요.</p><button type="submit">댓글 등록</button></div></form>
    </section>
    {related.length > 0 && <section className={styles.related}>
      <header><h2>이런 상품도 있어요</h2><Link href="/pass-it-on">더 보기<ChevronRight size={15} aria-hidden /></Link></header>
      <div>{related.map((item) => <Link href={`/pass-it-on/${item.id}`} key={item.id}>{item.image ? <span className={styles.thumbnail}><Image src={item.image} alt={item.title} fill sizes="(max-width: 728px) 30vw, 220px" unoptimized /></span> : <span className={styles.placeholder}><ShoppingBag aria-hidden /></span>}<h3>{item.title}</h3><strong>{price(item)}</strong><span>{item.city}</span></Link>)}</div>
    </section>}
  </div>;
}
