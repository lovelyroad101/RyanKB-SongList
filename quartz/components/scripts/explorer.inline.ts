import { FileTrieNode } from "../../util/fileTrie"
import { FullSlug, resolveRelative, simplifySlug } from "../../util/path"
import { ContentDetails } from "../../plugins/emitters/contentIndex"

type MaybeHTMLElement = HTMLElement | undefined

interface ParsedOptions {
  folderClickBehavior: "collapse" | "link"
  folderDefaultState: "collapsed" | "open"
  useSavedState: boolean
  sortFn: (a: FileTrieNode, b: FileTrieNode) => number
  filterFn: (node: FileTrieNode) => boolean
  mapFn: (node: FileTrieNode) => void
  order: "sort" | "filter" | "map"[]
}

type FolderState = {
  path: string
  collapsed: boolean
}

let currentExplorerState: Array<FolderState>
function toggleExplorer(this: HTMLElement) {
  const nearestExplorer = this.closest(".explorer") as HTMLElement
  if (!nearestExplorer) return
  const explorerCollapsed = nearestExplorer.classList.toggle("collapsed")
  nearestExplorer.setAttribute(
    "aria-expanded",
    nearestExplorer.getAttribute("aria-expanded") === "true" ? "false" : "true",
  )

  if (!explorerCollapsed) {
    // Stop <html> from being scrollable when mobile explorer is open
    document.documentElement.classList.add("mobile-no-scroll")
  } else {
    document.documentElement.classList.remove("mobile-no-scroll")
  }
}

function toggleFolder(evt: MouseEvent) {
  evt.stopPropagation()
  const target = evt.target as MaybeHTMLElement
  if (!target) return

  // Check if target was svg icon or button
  const isSvg = target.nodeName === "svg"

  // corresponding <ul> element relative to clicked button/folder
  const folderContainer = (
    isSvg
      ? // svg -> div.folder-container
        target.parentElement
      : // button.folder-button -> div -> div.folder-container
        target.parentElement?.parentElement
  ) as MaybeHTMLElement
  if (!folderContainer) return
  const childFolderContainer = folderContainer.nextElementSibling as MaybeHTMLElement
  if (!childFolderContainer) return

  childFolderContainer.classList.toggle("open")

  // Collapse folder container
  const isCollapsed = !childFolderContainer.classList.contains("open")
  setFolderState(childFolderContainer, isCollapsed)

  const currentFolderState = currentExplorerState.find(
    (item) => item.path === folderContainer.dataset.folderpath,
  )
  if (currentFolderState) {
    currentFolderState.collapsed = isCollapsed
  } else {
    currentExplorerState.push({
      path: folderContainer.dataset.folderpath as FullSlug,
      collapsed: isCollapsed,
    })
  }

  const stringifiedFileTree = JSON.stringify(currentExplorerState)
  localStorage.setItem("fileTree", stringifiedFileTree)
}

function createFileNode(currentSlug: FullSlug, node: FileTrieNode): HTMLLIElement {
  const template = document.getElementById("template-file") as HTMLTemplateElement
  const clone = template.content.cloneNode(true) as DocumentFragment
  const li = clone.querySelector("li") as HTMLLIElement
  const a = li.querySelector("a") as HTMLAnchorElement
  a.href = resolveRelative(currentSlug, node.slug)
  a.dataset.for = node.slug
  a.textContent = node.displayName

  if (currentSlug === node.slug) {
    a.classList.add("active")
  }

  return li
}

function createFolderNode(
  currentSlug: FullSlug,
  node: FileTrieNode,
  opts: ParsedOptions,
): HTMLLIElement {
  const template = document.getElementById("template-folder") as HTMLTemplateElement
  const clone = template.content.cloneNode(true) as DocumentFragment
  const li = clone.querySelector("li") as HTMLLIElement
  const folderContainer = li.querySelector(".folder-container") as HTMLElement
  const titleContainer = folderContainer.querySelector("div") as HTMLElement
  const folderOuter = li.querySelector(".folder-outer") as HTMLElement
  const ul = folderOuter.querySelector("ul") as HTMLUListElement

  const folderPath = node.slug
  folderContainer.dataset.folderpath = folderPath

  if (opts.folderClickBehavior === "link") {
    // Replace button with link for link behavior
    const button = titleContainer.querySelector(".folder-button") as HTMLElement
    const a = document.createElement("a")
    a.href = resolveRelative(currentSlug, folderPath)
    a.dataset.for = folderPath
    a.className = "folder-title"
    a.textContent = node.displayName
    button.replaceWith(a)
  } else {
    const span = titleContainer.querySelector(".folder-title") as HTMLElement
    span.textContent = node.displayName
  }

  // if the saved state is collapsed or the default state is collapsed
  const isCollapsed =
    currentExplorerState.find((item) => item.path === folderPath)?.collapsed ??
    opts.folderDefaultState === "collapsed"

  // if this folder is a prefix of the current path we
  // want to open it anyways
  const simpleFolderPath = simplifySlug(folderPath)
  const folderIsPrefixOfCurrentSlug =
    simpleFolderPath === currentSlug.slice(0, simpleFolderPath.length)

  if (!isCollapsed || folderIsPrefixOfCurrentSlug) {
    folderOuter.classList.add("open")
  }

  for (const child of node.children) {
    const childNode = child.isFolder
      ? createFolderNode(currentSlug, child, opts)
      : createFileNode(currentSlug, child)
    ul.appendChild(childNode)
  }

  return li
}

async function setupExplorer(currentSlug: FullSlug) {
  const allExplorers = document.querySelectorAll("div.explorer") as NodeListOf<HTMLElement>

  for (const explorer of allExplorers) {
    const dataFns = JSON.parse(explorer.dataset.dataFns || "{}")
    const opts: ParsedOptions = {
      folderClickBehavior: (explorer.dataset.behavior || "collapse") as "collapse" | "link",
      folderDefaultState: (explorer.dataset.collapsed || "collapsed") as "collapsed" | "open",
      useSavedState: explorer.dataset.savestate === "true",
      order: dataFns.order || ["filter", "map", "sort"],
      sortFn: new Function("return " + (dataFns.sortFn || "undefined"))(),
      filterFn: new Function("return " + (dataFns.filterFn || "undefined"))(),
      mapFn: new Function("return " + (dataFns.mapFn || "undefined"))(),
    }

    // Get folder state from local storage
    const storageTree = localStorage.getItem("fileTree")
    const serializedExplorerState = storageTree && opts.useSavedState ? JSON.parse(storageTree) : []
    const oldIndex = new Map<string, boolean>(
      serializedExplorerState.map((entry: FolderState) => [entry.path, entry.collapsed]),
    )

    const data = await fetchData
    const entries = [...Object.entries(data)] as [FullSlug, ContentDetails][]
    const trie = FileTrieNode.fromEntries(entries)

    // Apply functions in order
    for (const fn of opts.order) {
      switch (fn) {
        case "filter":
          if (opts.filterFn) trie.filter(opts.filterFn)
          break
        case "map":
          if (opts.mapFn) trie.map(opts.mapFn)
          break
        case "sort":
          if (opts.sortFn) trie.sort(opts.sortFn)
          break
      }
    }

    // Get folder paths for state management
    const folderPaths = trie.getFolderPaths()
    currentExplorerState = folderPaths.map((path) => {
      const previousState = oldIndex.get(path)
      // 預設展開第一層分類資料夾（例如 Ryan KB-Song List），內層各語系資料夾維持摺疊
      const isTopLevelFolder = !simplifySlug(path).includes("/")
      return {
        path,
        collapsed:
          previousState === undefined
            ? isTopLevelFolder
              ? false
              : opts.folderDefaultState === "collapsed"
            : previousState,
      }
    })

    const explorerUl = explorer.querySelector(".explorer-ul")
    if (!explorerUl) continue

    // Create and insert new content
    const fragment = document.createDocumentFragment()
    for (const child of trie.children) {
      const node = child.isFolder
        ? createFolderNode(currentSlug, child, opts)
        : createFileNode(currentSlug, child)

      fragment.appendChild(node)
    }
    explorerUl.insertBefore(fragment, explorerUl.firstChild)

    // restore explorer scrollTop position if it exists
    const explorerContent = explorer.querySelector(".explorer-content") as HTMLElement | null
    const scrollTarget = explorerContent ?? explorerUl
    const scrollTop = sessionStorage.getItem("explorerScrollTop")
    if (scrollTop) {
      scrollTarget.scrollTop = parseInt(scrollTop)
    } else {
      // try to scroll to the active element if it exists
      const activeElement = explorerUl.querySelector(".active")
      if (activeElement) {
        activeElement.scrollIntoView({ behavior: "smooth" })
      }
    }

    // 強制確保電腦版滑鼠滾輪＆手機版手指觸控皆可直接捲動左側選單
    if (explorerContent) {
      const onWheel = (evt: WheelEvent) => {
        if (explorerContent.scrollHeight <= explorerContent.clientHeight) return
        if (evt.deltaY !== 0) {
          let dy = evt.deltaY
          if (evt.deltaMode === 1) dy *= 32
          else if (evt.deltaMode === 2) dy *= explorerContent.clientHeight
          explorerContent.scrollTop += dy
          evt.preventDefault()
          evt.stopPropagation()
        }
      }
      explorer.addEventListener("wheel", onWheel, { passive: false })
      window.addCleanup(() => explorer.removeEventListener("wheel", onWheel))

      let touchStartY = 0
      let lastTouchY = 0
      let lastTouchTime = 0
      let velocity = 0
      let isDragging = false
      let momentumRaf = 0

      const stopMomentum = () => {
        if (momentumRaf) {
          cancelAnimationFrame(momentumRaf)
          momentumRaf = 0
        }
      }

      const onTouchStart = (evt: TouchEvent) => {
        if (evt.touches.length !== 1) return
        stopMomentum()
        touchStartY = evt.touches[0].clientY
        lastTouchY = touchStartY
        lastTouchTime = performance.now()
        velocity = 0
        isDragging = false
      }

      const onTouchMove = (evt: TouchEvent) => {
        if (evt.touches.length !== 1) return
        if (explorerContent.scrollHeight <= explorerContent.clientHeight) return
        const currentY = evt.touches[0].clientY
        const now = performance.now()
        if (!isDragging && Math.abs(touchStartY - currentY) > 3) {
          isDragging = true
        }
        if (isDragging) {
          const stepDy = lastTouchY - currentY
          const dt = now - lastTouchTime
          if (dt > 0) {
            const instantV = stepDy / dt
            velocity = velocity * 0.35 + instantV * 0.65
          }
          explorerContent.scrollTop += stepDy
          lastTouchY = currentY
          lastTouchTime = now
          evt.preventDefault()
          evt.stopPropagation()
        }
      }

      const onTouchEnd = () => {
        if (!isDragging) return
        isDragging = false
        if (performance.now() - lastTouchTime > 80) {
          velocity = 0
          return
        }
        if (Math.abs(velocity) < 0.05) return

        let lastFrameTime = performance.now()
        const step = (now: number) => {
          const dt = Math.min(now - lastFrameTime, 50)
          lastFrameTime = now
          const prevTop = explorerContent.scrollTop
          explorerContent.scrollTop += velocity * dt
          velocity *= Math.pow(0.945, dt / 16.67)
          if (Math.abs(velocity) >= 0.02 && explorerContent.scrollTop !== prevTop) {
            momentumRaf = requestAnimationFrame(step)
          } else {
            momentumRaf = 0
          }
        }
        momentumRaf = requestAnimationFrame(step)
      }

      explorerContent.addEventListener("touchstart", onTouchStart, { passive: true })
      explorerContent.addEventListener("touchmove", onTouchMove, { passive: false })
      explorerContent.addEventListener("touchend", onTouchEnd, { passive: true })
      explorerContent.addEventListener("touchcancel", onTouchEnd, { passive: true })
      window.addCleanup(() => {
        stopMomentum()
        explorerContent.removeEventListener("touchstart", onTouchStart)
        explorerContent.removeEventListener("touchmove", onTouchMove)
        explorerContent.removeEventListener("touchend", onTouchEnd)
        explorerContent.removeEventListener("touchcancel", onTouchEnd)
      })
    }

    // Set up event handlers
    const explorerButtons = explorer.getElementsByClassName(
      "explorer-toggle",
    ) as HTMLCollectionOf<HTMLElement>
    for (const button of explorerButtons) {
      button.addEventListener("click", toggleExplorer)
      window.addCleanup(() => button.removeEventListener("click", toggleExplorer))
    }

    // Set up folder click handlers
    if (opts.folderClickBehavior === "collapse") {
      const folderButtons = explorer.getElementsByClassName(
        "folder-button",
      ) as HTMLCollectionOf<HTMLElement>
      for (const button of folderButtons) {
        button.addEventListener("click", toggleFolder)
        window.addCleanup(() => button.removeEventListener("click", toggleFolder))
      }
    }

    const folderIcons = explorer.getElementsByClassName(
      "folder-icon",
    ) as HTMLCollectionOf<HTMLElement>
    for (const icon of folderIcons) {
      icon.addEventListener("click", toggleFolder)
      window.addCleanup(() => icon.removeEventListener("click", toggleFolder))
    }
  }
}

document.addEventListener("prenav", async () => {
  // save explorer scrollTop position
  const explorer = document.querySelector(".explorer-content") ?? document.querySelector(".explorer-ul")
  if (!explorer) return
  sessionStorage.setItem("explorerScrollTop", explorer.scrollTop.toString())
})

document.addEventListener("nav", async (e: CustomEventMap["nav"]) => {
  const currentSlug = e.detail.url

  // 手機版一進入頁面就先收合側邊欄並解除背景捲動鎖定，避免載入清單期間閃爍或卡住主頁捲動
  for (const explorer of document.getElementsByClassName("explorer")) {
    const mobileExplorer = explorer.querySelector(".mobile-explorer")
    if (mobileExplorer && mobileExplorer.checkVisibility()) {
      explorer.classList.add("collapsed")
      explorer.setAttribute("aria-expanded", "false")
      document.documentElement.classList.remove("mobile-no-scroll")
    }
  }

  await setupExplorer(currentSlug)

  // if mobile hamburger is visible, collapse by default
  for (const explorer of document.getElementsByClassName("explorer")) {
    const mobileExplorer = explorer.querySelector(".mobile-explorer")
    if (!mobileExplorer) continue

    if (mobileExplorer.checkVisibility()) {
      explorer.classList.add("collapsed")
      explorer.setAttribute("aria-expanded", "false")

      // Allow <html> to be scrollable when mobile explorer is collapsed
      document.documentElement.classList.remove("mobile-no-scroll")
    }

    mobileExplorer.classList.remove("hide-until-loaded")
  }
})

window.addEventListener("resize", function () {
  // Only lock background scroll on mobile when explorer is loaded and actually open
  const explorer = document.querySelector(".explorer")
  const mobileExplorer = explorer?.querySelector(".mobile-explorer")
  if (
    explorer &&
    mobileExplorer &&
    mobileExplorer.checkVisibility() &&
    !mobileExplorer.classList.contains("hide-until-loaded") &&
    !explorer.classList.contains("collapsed")
  ) {
    document.documentElement.classList.add("mobile-no-scroll")
  } else {
    document.documentElement.classList.remove("mobile-no-scroll")
  }
})

function setFolderState(folderElement: HTMLElement, collapsed: boolean) {
  return collapsed ? folderElement.classList.remove("open") : folderElement.classList.add("open")
}
