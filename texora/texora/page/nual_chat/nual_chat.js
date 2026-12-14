frappe.pages["nual-chat"].on_page_load = function (wrapper) {

    const page = frappe.ui.make_app_page({
        parent: wrapper,
        title: "Nual Chat",
        single_column: true
    });

    $(wrapper).addClass("nual-fullscreen-page");

    $(wrapper).find(".page-head").hide();

    new NualChat(page);
};


class NualChat {

    constructor(page) {
        this.page = page;
        this.busy = false;
        this.timer = null;

        this.setup_styles();
        this.render();
        this.bind_events();

        requestAnimationFrame(() => this.adjust_height());
        $(window)
            .off("resize.nual")
            .on("resize.nual", () => {
                this.adjust_height();
            });
    }

    adjust_height() {

        const element = this.root[0];

        if (!element || !element.getClientRects().length) return;

        const top = element.getBoundingClientRect().top;

        const available_height = window.innerHeight - top - 10;

        element.style.height = `${Math.max(0, available_height)}px`;
    }

    render() {

        this.page.main.html(`
            <div class="nual-app">

                <div class="nual-header">
                    <div class="nual-brand">
                        <div class="nual-logo">N</div>
                        <div>
                            <h2>nual.</h2>
                            <small>
                                Intelligence, woven into business.
                            </small>
                        </div>
                    </div>

                    <button class="nual-new-chat">
                        + New Chat
                    </button>
                </div>

                <div class="nual-messages">

                    <div class="nual-welcome">

                        <div class="nual-welcome-logo">N</div>

                        <h2>How can I help you today?</h2>

                        <p>
                            Your intelligent companion for
                            Texora's business operations.
                        </p>

                        <div class="nual-suggestions">

                            <button class="nual-suggestion"
                                data-question="How much Cotton Fabric is in stock?">
                                <strong>📦 Inventory</strong>
                                <span>Check item availability</span>
                            </button>

                            <button class="nual-suggestion"
                                data-question="Show stock in Stores warehouse.">
                                <strong>🏭 Warehouse</strong>
                                <span>Explore warehouse stock</span>
                            </button>

                            <button class="nual-suggestion"
                                data-question="What is a Purchase Order in ERPNext?">
                                <strong>🛒 Purchase</strong>
                                <span>Understand procurement</span>
                            </button>

                            <button class="nual-suggestion"
                                data-question="Explain BOM in ERPNext.">
                                <strong>⚙️ Manufacturing</strong>
                                <span>Explore production workflows</span>
                            </button>

                        </div>
                    </div>
                </div>

                <div class="nual-footer">

                    <div class="nual-input-box">

                        <textarea
                            class="nual-input"
                            placeholder="Ask Nual anything about Texora..."
                            rows="2"
                            maxlength="1000"
                        ></textarea>

                        <div class="nual-input-actions">

                            <span class="nual-model">
                                ● Local AI · Qwen3
                            </span>

                            <button class="nual-send"
                                aria-label="Send message">
                                ↑
                            </button>

                        </div>
                    </div>

                    <div class="nual-disclaimer">
                        Nual can make mistakes.
                        Verify important business information.
                    </div>

                </div>

            </div>
        `);

        this.root = this.page.main.find(".nual-app");
        this.messages = this.root.find(".nual-messages");
        this.input = this.root.find(".nual-input");
        this.send_button = this.root.find(".nual-send");
    }


    bind_events() {

        this.root.on("click", ".nual-send", () => {
            this.send_message();
        });

        this.root.on("keydown", ".nual-input", (event) => {

            if (
                event.key === "Enter" &&
                !event.shiftKey &&
                !event.originalEvent?.isComposing
            ) {
                event.preventDefault();
                this.send_message();
            }
        });

        this.root.on("click", ".nual-suggestion", (event) => {

            if (this.busy) return;

            const question = $(event.currentTarget)
                .attr("data-question");

            this.input.val(question);
            this.send_message();
        });

        this.root.on("click", ".nual-new-chat", () => {

            if (this.busy) {
                frappe.show_alert({
                    message: "Please wait for Nual to finish.",
                    indicator: "orange"
                });

                return;
            }

            this.reset_chat();
        });
    }


    async send_message() {

        if (this.busy) return;

        const message = this.input.val().trim();

        if (!message) return;

        this.busy = true;
        this.send_button.prop("disabled", true);

        this.root.find(".nual-welcome").remove();

        this.add_message("user", message);
        this.input.val("");

        const loading = this.show_loading();

        try {

            const response = await frappe.call({
                method: "texora.ai.nual.chatbot.chat",
                type: "POST",
                args: {
                    message: message
                },
                freeze: false
            });

            const answer = response.message?.response;

            this.add_message(
                "assistant",
                answer || "Nual returned an empty response."
            );

        } catch (error) {

            this.add_message(
                "assistant",
                "I couldn't process your request. " +
                "Please check whether Ollama is running " +
                "and try again."
            );

            console.error("Nual error:", error);

        } finally {

            clearInterval(this.timer);
            loading.remove();

            this.busy = false;

            this.send_button.prop("disabled", false);
            this.input.focus();

            this.scroll_to_bottom();
        }
    }


    add_message(role, content) {

        const is_user = role === "user";

        const row = $("<div>")
            .addClass("nual-message-row")
            .addClass(is_user ? "user-row" : "assistant-row");

        const avatar = $("<div>")
            .addClass("nual-avatar")
            .text(is_user ? "U" : "N");

        const body = $("<div>")
            .addClass("nual-message-body");

        const name = $("<div>")
            .addClass("nual-message-name")
            .text(is_user ? "You" : "Nual");

        const bubble = $("<div>")
            .addClass("nual-bubble")
            .text(content);

        body.append(name, bubble);

        if (!is_user) {

            const copy_button = $("<button>")
                .addClass("nual-copy")
                .text("Copy");

            copy_button.on("click", async () => {

                try {

                    await navigator.clipboard.writeText(content);

                    frappe.show_alert({
                        message: "Response copied",
                        indicator: "green"
                    });

                } catch (error) {

                    frappe.show_alert({
                        message: "Unable to copy response",
                        indicator: "orange"
                    });
                }
            });

            body.append(copy_button);
        }

        row.append(avatar, body);

        this.messages.append(row);

        this.scroll_to_bottom();
    }


    show_loading() {

        const loading = $(`
            <div class="nual-message-row assistant-row">
                <div class="nual-avatar">N</div>

                <div class="nual-message-body">
                    <div class="nual-message-name">Nual</div>

                    <div class="nual-loading">
                        <div class="nual-dots">
                            <span></span>
                            <span></span>
                            <span></span>
                        </div>

                        <span class="nual-elapsed">
                            Processing... 0s
                        </span>
                    </div>
                </div>
            </div>
        `);

        this.messages.append(loading);

        const start = Date.now();

        this.timer = setInterval(() => {

            const seconds = Math.floor(
                (Date.now() - start) / 1000
            );

            loading.find(".nual-elapsed")
                .text(`Processing... ${seconds}s`);

        }, 1000);

        this.scroll_to_bottom();

        return loading;
    }


    scroll_to_bottom() {

        const element = this.messages[0];

        element.scrollTop = element.scrollHeight;
    }


    reset_chat() {

        clearInterval(this.timer);

        this.root.off();

        this.render();
        this.bind_events();

        this.adjust_height();
    }


    setup_styles() {

        if (document.getElementById("nual-styles")) {
            return;
        }

        const style = document.createElement("style");

        style.id = "nual-styles";

        style.textContent = `

            .nual-fullscreen-page .page-head {
                display: none !important;
            }

            .nual-fullscreen-page .page-body {
                padding: 0 !important;
                margin: 0 !important;
            }

            .nual-fullscreen-page .page-content {
                padding: 0 !important;
                margin: 0 !important;
            }

            .nual-fullscreen-page .layout-main-section-wrapper {
                padding: 0 !important;
                margin: 0 !important;
            }

            .nual-fullscreen-page .layout-main-section {
                padding: 0 !important;
                margin: 0 !important;
                border: none !important;
            }

            .nual-fullscreen-page .page-form {
                display: none !important;
            }

            .nual-app {
                --nual-primary: #28534b;
                --nual-dark: #142e2b;
                --nual-light: #e1eee9;
                --nual-border: #dce5e2;

                display: flex;
                flex-direction: column;
                height: calc(100dvh - 20px);
                min-height: 0;
                background: var(--card-bg, #fff);
                border: 1px solid var(--border-color);
                border-radius: 12px;
                overflow: hidden;
            }

            .nual-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                background: var(--nual-dark);
                color: white;
                padding: 16px 24px;
            }

            .nual-brand {
                display: flex;
                align-items: center;
                gap: 12px;
            }

            .nual-logo,
            .nual-welcome-logo {
                display: flex;
                align-items: center;
                justify-content: center;
                font-weight: 800;
                background: var(--nual-primary);
                color: white;
                border-radius: 14px;
            }

            .nual-logo {
                width: 44px;
                height: 44px;
                font-size: 25px;
            }

            .nual-brand h2 {
                margin: 0;
                color: white;
                font-size: 26px;
                font-weight: 800;
                letter-spacing: -1px;
            }

            .nual-brand small {
                color: #b8d6cc;
                font-size: 11px;
            }

            .nual-new-chat {
                border: 1px solid #52736b;
                background: transparent;
                color: white;
                padding: 8px 14px;
                border-radius: 8px;
                cursor: pointer;
            }

            .nual-new-chat:hover {
                background: var(--nual-primary);
            }

            .nual-messages {
                flex: 1;
                min-height: 0;
                overflow-y: auto;
                padding: 24px;
            }

            .nual-welcome {
                max-width: 650px;
                margin: 35px auto;
                text-align: center;
            }

            .nual-welcome-logo {
                width: 70px;
                height: 70px;
                margin: 0 auto 20px;
                font-size: 38px;
            }

            .nual-welcome h2 {
                font-size: 26px;
                font-weight: 700;
            }

            .nual-welcome p {
                color: var(--text-muted);
                margin-bottom: 30px;
            }

            .nual-suggestions {
                display: grid;
                grid-template-columns: repeat(2, 1fr);
                gap: 12px;
            }

            .nual-suggestion {
                text-align: left;
                background: var(--card-bg, #fff);
                color: var(--text-color);
                border: 1px solid var(--border-color);
                border-radius: 12px;
                padding: 18px;
                cursor: pointer;
                transition: 0.2s;
            }

            .nual-suggestion:hover {
                border-color: #65998a;
                transform: translateY(-2px);
            }

            .nual-suggestion strong,
            .nual-suggestion span {
                display: block;
            }

            .nual-suggestion span {
                color: var(--text-muted);
                font-size: 12px;
                margin-top: 6px;
            }

            .nual-message-row {
                display: flex;
                align-items: flex-start;
                gap: 12px;
                max-width: 850px;
                margin: 0 auto 24px;
            }

            .nual-avatar {
                width: 34px;
                height: 34px;
                flex-shrink: 0;
                display: flex;
                align-items: center;
                justify-content: center;
                background: var(--nual-primary);
                color: white;
                font-weight: 700;
                border-radius: 10px;
            }

            .nual-message-body {
                max-width: 85%;
                min-width: 0;
            }

            .nual-message-name {
                font-size: 12px;
                font-weight: 600;
                margin-bottom: 6px;
            }

            .nual-bubble {
                background: var(--control-bg, #f5f7f6);
                padding: 14px 18px;
                border-radius: 0 14px 14px 14px;
                line-height: 1.7;
                white-space: pre-wrap;
                overflow-wrap: anywhere;
                font-size: 14px;
            }

            .user-row {
                flex-direction: row-reverse;
            }

            .user-row .nual-message-name {
                text-align: right;
            }

            .user-row .nual-bubble {
                background: var(--nual-primary);
                color: white;
                border-radius: 14px 0 14px 14px;
            }

            .user-row .nual-avatar {
                background: #64748b;
            }

            .nual-copy {
                background: transparent;
                border: none;
                color: var(--text-muted);
                padding: 6px 0;
                font-size: 12px;
                cursor: pointer;
            }

            .nual-footer {
                padding: 12px 24px 16px;
                border-top: 1px solid var(--border-color);
            }

            .nual-input-box {
                max-width: 850px;
                margin: auto;
                border: 1px solid var(--border-color);
                border-radius: 16px;
                padding: 12px;
            }

            .nual-input-box:focus-within {
                border-color: #65998a;
            }

            .nual-input {
                width: 100%;
                background: transparent;
                color: var(--text-color);
                border: none;
                outline: none;
                resize: vertical;
                max-height: 150px;
                padding: 8px;
                font-size: 14px;
            }

            .nual-input-actions {
                display: flex;
                justify-content: space-between;
                align-items: center;
                padding: 0 5px;
            }

            .nual-model {
                color: #65998a;
                font-size: 11px;
            }

            .nual-send {
                width: 36px;
                height: 36px;
                background: var(--nual-primary);
                color: white;
                border: none;
                border-radius: 10px;
                font-size: 23px;
                cursor: pointer;
            }

            .nual-send:disabled {
                opacity: 0.4;
                cursor: not-allowed;
            }

            .nual-disclaimer {
                text-align: center;
                font-size: 11px;
                color: var(--text-muted);
                margin-top: 10px;
            }

            .nual-loading {
                display: flex;
                align-items: center;
                gap: 12px;
                padding: 12px;
                color: var(--text-muted);
                font-size: 12px;
            }

            .nual-dots {
                display: flex;
                gap: 4px;
            }

            .nual-dots span {
                width: 7px;
                height: 7px;
                border-radius: 50%;
                background: #65998a;
                animation: nual-pulse 1.4s infinite;
            }

            .nual-dots span:nth-child(2) {
                animation-delay: 0.2s;
            }

            .nual-dots span:nth-child(3) {
                animation-delay: 0.4s;
            }

            @keyframes nual-pulse {
                0%, 80%, 100% {
                    opacity: 0.4;
                    transform: translateY(0);
                }
                40% {
                    opacity: 1;
                    transform: translateY(-5px);
                }
            }

            @media (max-width: 600px) {

                .nual-suggestions {
                    grid-template-columns: 1fr;
                }

                .nual-header,
                .nual-messages,
                .nual-footer {
                    padding: 12px;
                }

                .nual-brand small {
                    display: none;
                }

                .nual-welcome h2 {
                    font-size: 20px;
                }
            }
        `;

        
style.textContent += `

    /* ==========================================
       NUAL - BLACK & CRIMSON RED THEME
       ========================================== */

    .nual-app {
        --nual-primary: #c62828;
        --nual-dark: #121212;
        --nual-light: #fce8e8;
        --nual-border: #454545;
        --nual-hover: #991b1b;
        --nual-accent: #ef5350;
    }

    /* Header */

    .nual-app .nual-header {
        background: #121212;
        color: #ffffff;
        border-bottom: 3px solid var(--nual-primary);
    }

    .nual-app .nual-brand h2 {
        color: #ffffff;
    }

    .nual-app .nual-brand small {
        color: #cccccc;
    }

    /* Nual logos */

    .nual-app .nual-logo,
    .nual-app .nual-welcome-logo {
        background: var(--nual-primary);
        color: #ffffff;
        box-shadow: 0 4px 15px rgba(198, 40, 40, 0.20);
    }

    /* New Chat button */

    .nual-app .nual-new-chat {
        background: transparent;
        border: 1px solid var(--nual-primary);
        color: #ffffff;
        transition: all 0.2s ease;
    }

    .nual-app .nual-new-chat:hover {
        background: var(--nual-primary);
        border-color: var(--nual-primary);
    }

    /* Welcome section */

    .nual-app .nual-welcome h2 {
        color: var(--text-color);
    }

    .nual-app .nual-welcome p {
        color: var(--text-muted);
    }

    /* Suggestion cards */

    .nual-app .nual-suggestion {
        background: var(--card-bg);
        color: var(--text-color);
        border: 1px solid var(--border-color);
        transition: all 0.2s ease;
    }

    .nual-app .nual-suggestion:hover {
        border-color: var(--nual-primary);
        background: rgba(198, 40, 40, 0.06);
        box-shadow: 0 4px 15px rgba(198, 40, 40, 0.10);
        transform: translateY(-2px);
    }

    .nual-app .nual-suggestion:hover strong {
        color: var(--nual-accent);
    }

    /* Chat avatars */

    .nual-app .nual-avatar {
        background: var(--nual-primary);
        color: #ffffff;
    }

    .nual-app .user-row .nual-avatar {
        background: #424242;
        color: #ffffff;
    }

    /* Assistant messages */

    .nual-app .assistant-row .nual-bubble {
        background: var(--control-bg);
        color: var(--text-color);
        border: 1px solid var(--border-color);
        text-align: left;
    }

    /* User messages */

    .nual-app .user-row .nual-bubble {
        background: var(--nual-primary);
        color: #ffffff;
        text-align: left;
    }

    /* Copy button */

    .nual-app .nual-copy:hover {
        color: var(--nual-accent);
    }

    /* Footer */

    .nual-app .nual-footer {
        border-top: 1px solid var(--border-color);
    }

    /* Input box */

    .nual-app .nual-input-box {
        background: var(--card-bg);
        border: 1px solid var(--border-color);
        transition: all 0.2s ease;
    }

    .nual-app .nual-input-box:focus-within {
        border-color: var(--nual-primary);
        box-shadow: 0 0 0 3px rgba(198, 40, 40, 0.10);
    }

    .nual-app .nual-input {
        background: transparent;
        color: var(--text-color);
        caret-color: var(--nual-primary);
    }

    .nual-app .nual-input::placeholder {
        color: var(--text-muted);
    }

    /* Local AI status */

    .nual-app .nual-model {
        color: var(--nual-accent);
        font-weight: 500;
    }

    /* Send button */

    .nual-app .nual-send {
        background: var(--nual-primary);
        color: #ffffff;
        transition: all 0.2s ease;
    }

    .nual-app .nual-send:hover:not(:disabled) {
        background: var(--nual-hover);
        box-shadow: 0 3px 12px rgba(198, 40, 40, 0.25);
    }

    .nual-app .nual-send:disabled {
        opacity: 0.4;
        cursor: not-allowed;
    }

    /* Loading animation */

    .nual-app .nual-dots span {
        background: var(--nual-accent);
    }

    /* Scrollbar */

    .nual-app .nual-messages::-webkit-scrollbar {
        width: 6px;
    }

    .nual-app .nual-messages::-webkit-scrollbar-thumb {
        background: #777777;
        border-radius: 10px;
    }

    .nual-app .nual-messages::-webkit-scrollbar-thumb:hover {
        background: var(--nual-primary);
    }

    /* Text selection */

    .nual-app ::selection {
        background: var(--nual-primary);
        color: #ffffff;
    }

`;

document.head.appendChild(style);

    }
}

