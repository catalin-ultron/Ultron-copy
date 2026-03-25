/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: [
    "remark-gfm",
    "micromark-extension-gfm",
    "micromark-extension-gfm-autolink-literal",
    "micromark-extension-gfm-footnote",
    "micromark-extension-gfm-strikethrough",
    "micromark-extension-gfm-table",
    "micromark-extension-gfm-tagfilter",
    "micromark-extension-gfm-task-list-item",
    "mdast-util-gfm",
    "mdast-util-gfm-autolink-literal",
    "mdast-util-gfm-footnote",
    "mdast-util-gfm-strikethrough",
    "mdast-util-gfm-table",
    "mdast-util-gfm-task-list-item",
    "mdast-util-find-and-replace",
    "mdast-util-to-markdown",
    "ccount",
    "devlop",
    "longest-streak",
    "markdown-table",
  ],
};

export default nextConfig;
