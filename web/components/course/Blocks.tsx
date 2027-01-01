import type { Block } from "@/lib/courses/types";
import { AskBlock } from "./AskBlock";
import { RichText } from "./RichText";
import { SketchBlock } from "./SketchBlock";

function BlockView({ block }: { block: Block }) {
  switch (block.k) {
    case "p":
      return (
        <p className="mt-4 text-[17px] leading-7">
          <RichText text={block.text} />
        </p>
      );
    case "h":
      return <h2 className="mt-8 text-[20px] leading-7 font-semibold tracking-tight">{block.text}</h2>;
    case "list":
      return (
        <ul className="mt-4 list-disc space-y-2 pl-5 text-[17px] leading-7 marker:text-muted">
          {block.items.map((item) => (
            <li key={item}>
              <RichText text={item} />
            </li>
          ))}
        </ul>
      );
    case "code":
      return (
        <figure className="mt-6 overflow-hidden rounded-lg border border-line-hover bg-terminal">
          <figcaption className="border-b border-line bg-panel px-4 py-2 text-[13px] text-muted">{block.caption}</figcaption>
          <pre tabIndex={0} className="overflow-x-auto px-4 py-3 font-mono text-[13px] leading-5">
            {block.code}
          </pre>
        </figure>
      );
    case "table":
      return (
        <div tabIndex={0} role="region" aria-label="Table" className="mt-6 overflow-x-auto rounded-lg border border-line-hover">
          <table className="w-full text-left text-[13px] leading-5">
            <thead className="bg-panel text-muted">
              <tr>
                {block.head.map((cell) => (
                  <th key={cell} scope="col" className="px-3 py-2 font-medium">
                    {cell}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row) => (
                <tr key={row[0]} className="border-t border-line">
                  {row.map((cell, index) => (
                    <td key={index} className={`px-3 py-2 ${index === 0 ? "font-mono" : ""}`}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "remember":
      return (
        <p className="mt-8 rounded-lg border border-line-hover bg-panel px-4 py-3 text-[17px] leading-7 font-medium">
          <span className="block text-xs text-copper">Remember</span>
          {block.text}
        </p>
      );
    case "myth":
      return (
        <div className="mt-8 border-l-2 border-gold pl-4">
          <p className="text-xs font-medium text-gold">Sounds right, isn’t</p>
          <p className="mt-1 text-[17px] leading-7 font-medium">
            <RichText text={block.claim} />
          </p>
          <p className="mt-1 text-[15px] leading-[22px] text-muted">
            <RichText text={block.truth} />
          </p>
        </div>
      );
    case "terms":
      return (
        <dl className="mt-8 divide-y divide-line border-y border-line text-[15px] leading-[22px]">
          {block.terms.map(({ term, meaning }) => (
            <div key={term} className="gap-4 py-2.5 sm:grid sm:grid-cols-[10rem_1fr]">
              <dt className="font-medium">{term}</dt>
              <dd className="text-muted">
                <RichText text={meaning} />
              </dd>
            </div>
          ))}
        </dl>
      );
    case "sketch":
      return <SketchBlock task={block.task} code={block.code} parts={block.parts} tryLines={block.tryLines} />;
    case "ask":
      return <AskBlock q={block.q} options={block.options} answer={block.answer} why={block.why} />;
  }
}

export const Blocks = ({ blocks }: { blocks: Block[] }) => blocks.map((block, index) => <BlockView key={index} block={block} />);
