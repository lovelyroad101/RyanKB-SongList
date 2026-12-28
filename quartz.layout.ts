import { PageLayout, SharedLayout } from "./quartz/cfg"
import * as Component from "./quartz/components"

const explorerConfig = {
  sortFn: (a: any, b: any) => {
    if ((!a.isFolder && !b.isFolder) || (a.isFolder && b.isFolder)) {
      const hasCjk = (s: string) => /[\u4e00-\u9fff]/.test(s)
      const aName = a.displayName.split(" - ")[0].trim()
      const bName = b.displayName.split(" - ")[0].trim()
      if (!a.isFolder && hasCjk(aName) && hasCjk(bName)) {
        const aLen = Array.from(aName.replace(/\s+/g, "")).length
        const bLen = Array.from(bName.replace(/\s+/g, "")).length
        if (aLen !== bLen) return aLen - bLen
        return aName.localeCompare(bName, "zh-CN-u-co-pinyin", {
          numeric: true,
          sensitivity: "base",
        })
      }
      return a.displayName.localeCompare(b.displayName, "zh-CN-u-co-pinyin", {
        numeric: true,
        sensitivity: "base",
      })
    }
    return a.isFolder ? -1 : 1
  },
}

// components shared across all pages
export const sharedPageComponents: SharedLayout = {
  head: Component.Head(),
  header: [],
  afterBody: [],
  footer: Component.Footer({
    links: {
      GitHub: "https://github.com/jackyzha0/quartz",
      "Discord Community": "https://discord.gg/cRFFHYye7t",
    },
  }),
}

// components for pages that display a single page (e.g. a single note)
export const defaultContentPageLayout: PageLayout = {
  beforeBody: [
    Component.ConditionalRender({
      component: Component.Breadcrumbs(),
      condition: (page) => page.fileData.slug !== "index",
    }),
    Component.ArticleTitle(),
    Component.ContentMeta(),
    // Component.TagList(),
  ],
  left: [
    Component.PageTitle(),
    Component.MobileOnly(Component.Spacer()),
    Component.Flex({
      components: [
        {
          Component: Component.Search(),
          grow: true,
        },
        { Component: Component.Darkmode() },
        { Component: Component.ReaderMode() },
      ],
    }),
    Component.Explorer(explorerConfig),
  ],
  right: [
    Component.Graph(),
    Component.DesktopOnly(Component.TableOfContents()),
    Component.Backlinks(),
  ],
}

// components for pages that display lists of pages  (e.g. tags or folders)
export const defaultListPageLayout: PageLayout = {
  beforeBody: [Component.Breadcrumbs(), Component.ArticleTitle(), Component.ContentMeta()],
  left: [
    Component.PageTitle(),
    Component.MobileOnly(Component.Spacer()),
    Component.Flex({
      components: [
        {
          Component: Component.Search(),
          grow: true,
        },
        { Component: Component.Darkmode() },
      ],
    }),
    Component.Explorer(explorerConfig),
  ],
  right: [],
}
