import type { ReactNode } from "react";
import { parseMarkdown, type MarkdownInline } from "@/lib/markdown";

function renderInline(nodes: MarkdownInline[], keyPrefix: string): ReactNode[] {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}-${index}`;
    switch (node.type) {
      case "text":
        return <span key={key}>{node.value}</span>;
      case "strong":
        return <strong key={key}>{renderInline(node.children, key)}</strong>;
      case "em":
        return <em key={key}>{renderInline(node.children, key)}</em>;
      case "code":
        return <code key={key}>{node.value}</code>;
      case "link": {
        const external = /^https?:\/\//i.test(node.href);
        return (
          <a key={key} href={node.href} {...(external ? { target: "_blank", rel: "noreferrer" } : {})}>
            {renderInline(node.children, key)}
          </a>
        );
      }
    }
  });
}

export function MarkdownBody({ source }: { source: string }) {
  const blocks = parseMarkdown(source);

  return (
    <div className="blog-prose">
      {blocks.map((block, index) => {
        const key = `block-${index}`;
        switch (block.type) {
          case "heading": {
            const Tag = (`h${block.level}` as "h1" | "h2" | "h3");
            return <Tag key={key}>{renderInline(block.children, key)}</Tag>;
          }
          case "paragraph":
            return <p key={key}>{renderInline(block.children, key)}</p>;
          case "blockquote":
            return (
              <blockquote key={key}>
                <p>{renderInline(block.children, key)}</p>
              </blockquote>
            );
          case "list": {
            const Tag = block.ordered ? "ol" : "ul";
            return (
              <Tag key={key}>
                {block.items.map((item, itemIndex) => (
                  <li key={`${key}-${itemIndex}`}>{renderInline(item, `${key}-${itemIndex}`)}</li>
                ))}
              </Tag>
            );
          }
          case "code":
            return (
              <pre key={key}>
                <code data-language={block.language || undefined}>{block.value}</code>
              </pre>
            );
        }
      })}
    </div>
  );
}
