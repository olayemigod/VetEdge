(function installVetEdgePostQaNavigationHardening(global) {
	"use strict";

	if (!global || global.__vetedgePostQaNavigationHardeningInstalled) return;
	global.__vetedgePostQaNavigationHardeningInstalled = true;

	const SHELL_SELECTOR = ".edge-app-shell[data-edge-product]";
	const HOME_DATASET_KEY = "vetedgeDirectHome";
	const HOME_ATTRIBUTE = "data-vetedge-direct-home";
	const HOME_LABEL = "Veterinary Home";
	const PATIENTS_DATASET_KEY = "vetedgeDirectPatients";
	const PATIENTS_ATTRIBUTE = "data-vetedge-direct-patients";
	const PATIENTS_LABEL = "Patients";
	const PATIENTS_ROUTE = "/desk/vetedge-resource-center?resource=patients";
	const BILLING_CENTER_ROUTE = "/desk/vetedge-billing-center";
	const BILLING_SESSIONS_ROUTE = "/desk/vetedge-billing-sessions";
	const BILLING_SESSION_DOCTYPE = "Veterinary Billing Session";
	const PRIMARY_SECTION_LABELS = Object.freeze({
		Clinical: "Clinical Operations",
		"Front Desk": "Appointments",
	});
	const PRIMARY_SECTION_ORDER = Object.freeze([
		"Appointments",
		"Clinical Operations",
		"Hospital & Services",
		"Inventory / Pharmacy",
		"Billing Center",
		"Dashboard",
		"Reports",
	]);
	const PRODUCT_HOST_ID = "edge-product-menu-host";
	const PRODUCT_TRIGGER_ID = "edge-product-menu-trigger";
	const PRODUCT_PANEL_ID = "edge-product-menu-dropdown";
	const PRODUCT_OPEN_CLASS = "edge-product-menu--open";
	const LIFECYCLE_EVENTS = ["toolbar_setup", "page-change", "desktop_screen", "sidebar_setup"];
	let scheduled = null;
	let observer = null;

	function runtime() {
		return global.EdgeSuiteUI || global.EdgeUI || null;
	}

	function visible(element) {
		if (!element?.isConnected || element.hidden || element.getAttribute?.("aria-hidden") === "true") return false;
		const style = global.getComputedStyle?.(element);
		if (style?.display === "none" || style?.visibility === "hidden" || style?.contentVisibility === "hidden") return false;
		const rect = element.getBoundingClientRect?.();
		return Boolean(rect && rect.width > 0 && rect.height > 0);
	}

	function vetedgeShell() {
		return Array.from(global.document?.querySelectorAll?.(SHELL_SELECTOR) || []).find((shell) => {
			const product = String(shell.dataset?.edgeProduct || "").trim().toLowerCase();
			return visible(shell) && (product === "vetedge" || product === "veterinary");
		}) || null;
	}

	function directHomeTarget() {
		return String(global.location?.pathname || "").replace(/\/+$/, "") === "/desk/vetedge";
	}

	function directPatientsTarget() {
		const path = String(global.location?.pathname || "").replace(/\/+$/, "");
		if (path === "/desk/veterinary-patient" || path.startsWith("/desk/veterinary-patient/")) return true;
		if (path !== "/desk/vetedge-resource-center") return false;
		const params = new URLSearchParams(global.location?.search || "");
		return (params.get("resource") || "patients") === "patients";
	}

	function navigateRoute(route) {
		if (!route) return false;
		if (global.VetEdgeNavigationRecovery?.navigate?.(route)) return true;
		const adapter = runtime()?.getAdapter?.("navigation:vetedge") || runtime()?.getAdapter?.("navigation:veterinary");
		if (adapter?.open?.(route)) return true;
		global.location?.assign?.(route);
		return true;
	}

	function navigateHome() {
		return navigateRoute("/desk/vetedge");
	}

	function navigatePatients() {
		return navigateRoute(PATIENTS_ROUTE);
	}

	function visibleLabelNode(element) {
		return Array.from(element?.children || []).find((node) => !node.classList?.contains("edge-icon")) || null;
	}

	function sectionLabel(toggle) {
		const labelNode = visibleLabelNode(toggle);
		return String(labelNode?.textContent || toggle?.textContent || "").trim();
	}

	function setVisibleLabel(element, label) {
		if (!element) return false;
		const labelNode = visibleLabelNode(element);
		if (labelNode) {
			if (String(labelNode.textContent || "").trim() !== label) labelNode.textContent = label;
			return true;
		}
		const textNode = Array.from(element.childNodes || []).find((node) => node.nodeType === 3 && String(node.textContent || "").trim());
		if (textNode) {
			if (String(textNode.textContent || "").trim() !== label) textNode.textContent = label;
			return true;
		}
		const span = global.document?.createElement?.("span");
		if (!span) return false;
		span.className = "edge-sidebar-item__label";
		span.textContent = label;
		element.appendChild(span);
		return true;
	}

	function syncDirectHomeState(item) {
		if (!item) return false;
		item.dataset[HOME_DATASET_KEY] = "1";
		setVisibleLabel(item, HOME_LABEL);
		item.setAttribute("aria-label", HOME_LABEL);
		item.setAttribute("title", HOME_LABEL);
		item.removeAttribute("aria-expanded");
		item.removeAttribute("aria-controls");
		const active = directHomeTarget();
		item.classList.toggle("active", active);
		if (active) item.setAttribute("aria-current", "page");
		else item.removeAttribute("aria-current");
		return true;
	}

	function syncDirectPatientsState(item) {
		if (!item) return false;
		item.dataset[PATIENTS_DATASET_KEY] = "1";
		setVisibleLabel(item, PATIENTS_LABEL);
		item.setAttribute("aria-label", PATIENTS_LABEL);
		item.setAttribute("title", PATIENTS_LABEL);
		item.removeAttribute("aria-expanded");
		item.removeAttribute("aria-controls");
		const active = directPatientsTarget();
		item.classList.toggle("active", active);
		if (active) {
			const shell = item.closest?.(SHELL_SELECTOR);
			shell?.querySelectorAll?.(".edge-sidebar-item").forEach((candidate) => {
				if (candidate === item) return;
				candidate.classList.remove("active");
				candidate.removeAttribute("aria-current");
			});
			item.setAttribute("aria-current", "page");
		} else {
			item.removeAttribute("aria-current");
		}
		return true;
	}

	function patchDirectHome(shell) {
		const existing = shell.querySelector(`.edge-sidebar-item[${HOME_ATTRIBUTE}="1"]`);
		if (existing) return syncDirectHomeState(existing);

		const homeSection = Array.from(shell.querySelectorAll(".edge-sidebar__section")).find((section) => {
			const label = sectionLabel(section.querySelector(".edge-sidebar__section-toggle"));
			return label === "Home" || label === HOME_LABEL;
		});
		if (!homeSection) return false;

		const toggle = homeSection.querySelector(".edge-sidebar__section-toggle");
		const nestedItem = homeSection.querySelector(".edge-sidebar__items .edge-sidebar-item");
		if (!toggle && !nestedItem) return false;

		const directItem = nestedItem?.cloneNode(true) || toggle.cloneNode(true);
		directItem.classList.remove("edge-sidebar__section-toggle");
		directItem.classList.add("edge-sidebar-item");
		if (directItem.tagName === "BUTTON") directItem.type = "button";
		if (directItem.tagName === "A") directItem.setAttribute("href", "/desk/vetedge");
		directItem.querySelectorAll(".edge-icon").forEach((icon, index) => {
			if (index > 0) icon.remove();
		});
		syncDirectHomeState(directItem);
		homeSection.replaceWith(directItem);
		return true;
	}

	function patchDirectPatients(shell) {
		const existing = shell.querySelector(`.edge-sidebar-item[${PATIENTS_ATTRIBUTE}="1"]`);
		if (existing) return syncDirectPatientsState(existing);

		const patientsSection = Array.from(shell.querySelectorAll(".edge-sidebar__section")).find((section) => {
			const label = sectionLabel(section.querySelector(".edge-sidebar__section-toggle"));
			return label === PATIENTS_LABEL;
		});
		if (!patientsSection) return false;

		const toggle = patientsSection.querySelector(".edge-sidebar__section-toggle");
		const nestedItem = patientsSection.querySelector(".edge-sidebar__items .edge-sidebar-item");
		if (!toggle && !nestedItem) return false;

		const directItem = nestedItem?.cloneNode(true) || toggle.cloneNode(true);
		directItem.classList.remove("edge-sidebar__section-toggle");
		directItem.classList.add("edge-sidebar-item");
		if (directItem.tagName === "BUTTON") directItem.type = "button";
		if (directItem.tagName === "A") directItem.setAttribute("href", PATIENTS_ROUTE);
		directItem.querySelectorAll(".edge-icon").forEach((icon, index) => {
			if (index > 0) icon.remove();
		});
		syncDirectPatientsState(directItem);
		patientsSection.replaceWith(directItem);

		const directHome = shell.querySelector(`.edge-sidebar-item[${HOME_ATTRIBUTE}="1"]`);
		if (directHome?.parentElement === directItem.parentElement && directHome.nextElementSibling !== directItem) {
			directHome.insertAdjacentElement("afterend", directItem);
		}
		return true;
	}

	function primaryNodeLabel(node) {
		if (node?.matches?.(`[${HOME_ATTRIBUTE}="1"]`)) return HOME_LABEL;
		if (node?.matches?.(`[${PATIENTS_ATTRIBUTE}="1"]`)) return PATIENTS_LABEL;
		if (node?.classList?.contains("edge-sidebar__section")) {
			return sectionLabel(node.querySelector(".edge-sidebar__section-toggle"));
		}
		return "";
	}

	function primaryOrderAligned(shell) {
		const directHome = shell.querySelector(`.edge-sidebar-item[${HOME_ATTRIBUTE}="1"]`);
		if (!directHome?.parentElement) return false;
		const expectedOrder = [HOME_LABEL, PATIENTS_LABEL, ...PRIMARY_SECTION_ORDER];
		const actual = Array.from(directHome.parentElement.children)
			.map(primaryNodeLabel)
			.filter((label) => expectedOrder.includes(label));
		const expected = expectedOrder.filter((label) => actual.includes(label));
		return actual.join("|") === expected.join("|");
	}

	function normalizePrimarySections(shell) {
		const sections = Array.from(shell.querySelectorAll(".edge-sidebar__section"));
		sections.forEach((section) => {
			const toggle = section.querySelector(".edge-sidebar__section-toggle");
			const currentLabel = sectionLabel(toggle);
			const desiredLabel = PRIMARY_SECTION_LABELS[currentLabel];
			if (!desiredLabel) return;
			setVisibleLabel(toggle, desiredLabel);
			toggle?.setAttribute("aria-label", desiredLabel);
			toggle?.setAttribute("title", desiredLabel);
		});

		const directHome = shell.querySelector(`.edge-sidebar-item[${HOME_ATTRIBUTE}="1"]`);
		if (!directHome?.parentElement) return false;
		const directPatients = shell.querySelector(`.edge-sidebar-item[${PATIENTS_ATTRIBUTE}="1"]`);
		let anchor = directHome;
		if (directPatients?.parentElement === directHome.parentElement) {
			if (directHome.nextElementSibling !== directPatients) directHome.insertAdjacentElement("afterend", directPatients);
			anchor = directPatients;
		}
		const orderedSections = Array.from(shell.querySelectorAll(".edge-sidebar__section"));
		for (const label of PRIMARY_SECTION_ORDER) {
			const section = orderedSections.find((candidate) => {
				return sectionLabel(candidate.querySelector(".edge-sidebar__section-toggle")) === label;
			});
			if (!section || section.parentElement !== anchor.parentElement) continue;
			if (anchor.nextElementSibling !== section) anchor.insertAdjacentElement("afterend", section);
			anchor = section;
		}
		return true;
	}

	function sharedProductConfig() {
		try {
			return runtime()?.getProductMenuConfig?.() || null;
		} catch (_error) {
			return null;
		}
	}

	function productTarget(shell) {
		return shell.querySelector(".edge-topbar-actions") || shell.querySelector(".edge-topbar__brand") || null;
	}

	function gridIcon() {
		try {
			const icon = global.frappe?.utils?.icon?.("grid", "sm");
			if (icon) return icon;
		} catch (_error) {
			// Deterministic SVG fallback below.
		}
		return '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><circle cx="4" cy="4" r="1.5"></circle><circle cx="10" cy="4" r="1.5"></circle><circle cx="16" cy="4" r="1.5"></circle><circle cx="4" cy="10" r="1.5"></circle><circle cx="10" cy="10" r="1.5"></circle><circle cx="16" cy="10" r="1.5"></circle><circle cx="4" cy="16" r="1.5"></circle><circle cx="10" cy="16" r="1.5"></circle><circle cx="16" cy="16" r="1.5"></circle></svg>';
	}

	function createSharedHost(target) {
		const doc = global.document;
		let host = doc.getElementById(PRODUCT_HOST_ID);
		let trigger = doc.getElementById(PRODUCT_TRIGGER_ID);
		let panel = doc.getElementById(PRODUCT_PANEL_ID);

		if (!host) {
			host = doc.createElement("span");
			host.id = PRODUCT_HOST_ID;
			host.className = "edge-product-menu__host";
		}
		if (!trigger) {
			trigger = doc.createElement("button");
			trigger.id = PRODUCT_TRIGGER_ID;
			trigger.type = "button";
			trigger.className = "edge-product-menu__trigger";
			trigger.setAttribute("aria-haspopup", "menu");
			trigger.setAttribute("aria-expanded", "false");
			trigger.setAttribute("aria-label", "Open Veterinary product menu");
			trigger.innerHTML = gridIcon();
			host.appendChild(trigger);
		} else if (!host.contains(trigger)) {
			host.appendChild(trigger);
		}
		if (!target.contains(host)) target.prepend(host);

		if (!panel) {
			panel = doc.createElement("aside");
			panel.id = PRODUCT_PANEL_ID;
			panel.className = "edge-product-menu";
			panel.hidden = true;
			panel.setAttribute("role", "dialog");
			panel.setAttribute("aria-modal", "false");
			doc.body.appendChild(panel);
		}
		return { host, trigger, panel };
	}

	function routeProductItem(node) {
		const config = sharedProductConfig();
		const item = {
			link_type: node?.dataset?.linkType || "Page",
			link_to: node?.dataset?.linkTo || "",
			route: node?.dataset?.route || "",
		};
		if (item.link_to === BILLING_SESSION_DOCTYPE || item.link_to === "vetedge-billing-sessions") {
			return navigateRoute(BILLING_SESSIONS_ROUTE);
		}
		if (item.link_to === "vetedge-billing-center" || item.route === BILLING_CENTER_ROUTE) {
			return navigateRoute(BILLING_CENTER_ROUTE);
		}
		if (typeof config?.navigate === "function") {
			config.navigate(item);
			return true;
		}
		if (item.route) return navigateRoute(item.route);
		return false;
	}

	function bindSharedProductMenuNavigation(panel) {
		if (!panel || panel.dataset.vetedgeItemRoutingBound === "1") return;
		panel.dataset.vetedgeItemRoutingBound = "1";
		panel.addEventListener("click", (event) => {
			const item = event.target?.closest?.(".edge-product-menu__item");
			if (!item) return;
			event.preventDefault();
			event.stopPropagation();
			event.stopImmediatePropagation();
			routeProductItem(item);
			runtime()?.closeProductMenu?.();
		}, true);
	}

	function filterProductPanel(panel, query) {
		const term = String(query || "").trim().toLowerCase();
		let count = 0;
		panel.querySelectorAll(".edge-product-menu__section").forEach((section) => {
			let sectionCount = 0;
			section.querySelectorAll(".edge-product-menu__item").forEach((item) => {
				const match = !term || String(item.textContent || "").toLowerCase().includes(term);
				item.hidden = !match;
				if (match) {
					sectionCount += 1;
					count += 1;
				}
			});
			section.hidden = sectionCount === 0;
		});
		const resultCount = panel.querySelector(".edge-product-menu__result-count");
		if (resultCount) resultCount.textContent = String(count);
	}

	function bindRepairedProductMenu(host, trigger, panel) {
		if (host.dataset.vetedgeProductMenuBridgeBound === "1") return;
		host.dataset.vetedgeProductMenuBridgeBound = "1";

		trigger.addEventListener("click", (event) => {
			event.preventDefault();
			event.stopPropagation();
			event.stopImmediatePropagation();
			const edgeUI = runtime();
			if (!edgeUI) return;
			if (panel.hidden) edgeUI.openProductMenu?.();
			else edgeUI.closeProductMenu?.();
		}, true);

		panel.addEventListener("click", (event) => {
			const close = event.target?.closest?.(".edge-product-menu__close");
			if (!close) return;
			event.preventDefault();
			runtime()?.closeProductMenu?.();
		}, true);

		panel.addEventListener("input", (event) => {
			if (!event.target?.matches?.(".edge-product-menu__search")) return;
			filterProductPanel(panel, event.target.value);
		});
	}

	function ensureProductMenu(shell) {
		const edgeUI = runtime();
		const config = sharedProductConfig();
		if (!edgeUI || !config || !Array.isArray(config.sections) || !config.sections.length) return false;

		try { edgeUI.mountProductMenu?.(); } catch (_error) { /* bridge below */ }
		let host = global.document.getElementById(PRODUCT_HOST_ID);
		let trigger = global.document.getElementById(PRODUCT_TRIGGER_ID);
		let panel = global.document.getElementById(PRODUCT_PANEL_ID);
		if (panel) bindSharedProductMenuNavigation(panel);
		if (trigger && panel && visible(trigger)) return true;

		const target = productTarget(shell);
		if (!target) return false;
		({ host, trigger, panel } = createSharedHost(target));
		host.dataset.vetedgeProductMenuBridge = "1";
		bindSharedProductMenuNavigation(panel);
		bindRepairedProductMenu(host, trigger, panel);
		try { edgeUI.refreshProductMenu?.(); } catch (_error) { /* config remains available */ }
		return visible(trigger);
	}

	function repairUnresponsiveSharedTrigger(event) {
		const trigger = event.target?.closest?.(`#${PRODUCT_TRIGGER_ID}`);
		if (!trigger) return;
		const panel = global.document.getElementById(PRODUCT_PANEL_ID);
		if (!panel) return;
		global.setTimeout(() => {
			if (!panel.hidden || trigger.getAttribute("aria-expanded") === "true") return;
			const shell = vetedgeShell();
			if (!shell) return;
			ensureProductMenu(shell);
			try { runtime()?.openProductMenu?.(); } catch (_error) { /* leave repaired trigger available */ }
		}, 0);
	}

	function sidebarSameTabRoute(item) {
		if (!item) return "";
		const label = sectionLabel(item);
		if (label === "Billing Center") return BILLING_CENTER_ROUTE;
		if (label === "Billing Session" || label === "Billing Sessions") return BILLING_SESSIONS_ROUTE;
		return "";
	}

	function reconcile() {
		global.clearTimeout(scheduled);
		scheduled = null;
		const shell = vetedgeShell();
		if (!shell) return false;
		patchDirectHome(shell);
		patchDirectPatients(shell);
		normalizePrimarySections(shell);
		ensureProductMenu(shell);
		return true;
	}

	function schedule(delay = 0) {
		global.clearTimeout(scheduled);
		scheduled = global.setTimeout(reconcile, delay);
	}

	global.document?.addEventListener("click", (event) => {
		if (event.target?.closest?.("[data-product-key], .edge-product-switcher-flyout")) return;
		const shell = event.target?.closest?.(SHELL_SELECTOR);
		if (shell && !["vetedge", "veterinary"].includes(String(shell.dataset?.edgeProduct || "").toLowerCase())) return;
		if (!vetedgeShell()) return;
		const resolved = runtime()?.resolveProductFromRoute?.(global.location?.pathname);
		if (resolved?.key && !["vetedge", "veterinary"].includes(resolved.key)) return;
		const directHome = event.target?.closest?.(`[${HOME_ATTRIBUTE}="1"]`);
		if (directHome) {
			event.preventDefault();
			event.stopPropagation();
			event.stopImmediatePropagation();
			navigateHome();
			return;
		}
		const directPatients = event.target?.closest?.(`[${PATIENTS_ATTRIBUTE}="1"]`);
		if (directPatients) {
			event.preventDefault();
			event.stopPropagation();
			event.stopImmediatePropagation();
			navigatePatients();
			return;
		}
		const sidebarItem = event.target?.closest?.(".edge-sidebar-item");
		const sidebarRoute = sidebarSameTabRoute(sidebarItem);
		if (sidebarRoute) {
			event.preventDefault();
			event.stopPropagation();
			event.stopImmediatePropagation();
			navigateRoute(sidebarRoute);
			return;
		}
		repairUnresponsiveSharedTrigger(event);
	}, true);

	LIFECYCLE_EVENTS.forEach((eventName) => global.document?.addEventListener(eventName, () => schedule(0)));
	global.frappe?.router?.on?.("change", () => schedule(0));
	global.addEventListener?.("popstate", () => schedule(0));

	if (global.MutationObserver && global.document?.body) {
		observer = new global.MutationObserver(() => {
			const shell = vetedgeShell();
			if (!shell) return;
			const homePatched = shell.querySelector(`[${HOME_ATTRIBUTE}="1"]`);
			const patientsPatched = shell.querySelector(`[${PATIENTS_ATTRIBUTE}="1"]`);
			const trigger = global.document.getElementById(PRODUCT_TRIGGER_ID);
			if (!homePatched || !patientsPatched || !trigger || !visible(trigger) || !primaryOrderAligned(shell)) schedule(50);
		});
		observer.observe(global.document.body, { childList: true, subtree: true });
	}

	global.VetEdgePostQaNavigation = {
		reconcile,
		ensureProductMenu: () => {
			const shell = vetedgeShell();
			return shell ? ensureProductMenu(shell) : false;
		},
		navigateHome,
		navigatePatients,
		navigateRoute,
		state() {
			const shell = vetedgeShell();
			const host = global.document?.getElementById(PRODUCT_HOST_ID);
			return {
				activeShell: Boolean(shell),
				directHome: Boolean(shell?.querySelector?.(`[${HOME_ATTRIBUTE}="1"]`)),
				directPatients: Boolean(shell?.querySelector?.(`[${PATIENTS_ATTRIBUTE}="1"]`)),
				primaryOrderAligned: Boolean(shell && primaryOrderAligned(shell)),
				productTriggerVisible: visible(global.document?.getElementById(PRODUCT_TRIGGER_ID)),
				productMenuBridged: host?.dataset?.vetedgeProductMenuBridge === "1",
				productMenuOpen: !global.document?.getElementById(PRODUCT_PANEL_ID)?.hidden && global.document?.documentElement?.classList?.contains(PRODUCT_OPEN_CLASS),
			};
		},
	};

	if (global.document?.readyState === "loading") {
		global.document.addEventListener("DOMContentLoaded", () => schedule(0), { once: true });
	} else {
		schedule(0);
	}
})(window);
