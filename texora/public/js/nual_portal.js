(() => {

    "use strict";

    function initialize_nual() {

        console.log("[Nual] Initialization started");

    const user = frappe.session?.user;

    if (!user || user === "Guest") return;

    if (!/^\/(customer_dashboard|portal|orders|invoices|quotations|shipments|issues|projects|addresses|timesheets|material-request|me)(\/|$)/.test(
        window.location.pathname
    )) return;

    if (document.getElementById("nual-launcher")) return;

    class NualPortal {
        constructor() {
            this.loading = false;
            this.render();
            this.bind_events();
        }

        render() {
            $("body").append(`
                <button id="nual-launcher"
                        aria-label="Open Nual Chat">
                    N
                </button>

                <section id="nual-panel"
                         aria-label="Nual Customer Chat"
                         hidden>

                    <div class="nual-header">
                        <div class="nual-brand">
                            <div class="nual-logo">N</div>

                            <div>
                                <div class="nual-title">nual.</div>
                                <div class="nual-subtitle">
                                    Texora Customer Assistant
                                </div>
                            </div>
                        </div>

                        <button id="nual-close"
                                aria-label="Close chat">
                            &times;
                        </button>
                    </div>

                    <div id="nual-messages"
                         role="log"
                         aria-live="polite">

                        <div class="nual-message assistant">Hello! Welcome to Texora.<br>How can I help you today?</div>

                        <div class="nual-suggestions">
                            <button class="nual-suggestion">
                                How do I place an order?
                            </button>

                            <button class="nual-suggestion">
                                How do I view my invoices?
                            </button>

                            <button class="nual-suggestion">
                                How can I track my shipment?
                            </button>
                        </div>
                    </div>

                    <div class="nual-footer">
                        <div class="nual-input-area">
                            <textarea id="nual-input"
                                placeholder="Ask Nual anything..."
                                maxlength="1000"
                                aria-label="Your message"
                                rows="1"></textarea>

                            <button id="nual-send"
                                    aria-label="Send message">
                                &#10148;
                            </button>
                        </div>

                        <div class="nual-disclaimer">
                            Powered by Nual Intelligence
                        </div>
                    </div>

                </section>
            `);
        }

        bind_events() {
            $("#nual-launcher").on("click", () => {
                const panel = $("#nual-panel");

                panel.prop("hidden", !panel.prop("hidden"));

                if (!panel.prop("hidden")) {
                    $("#nual-input").trigger("focus");
                }
            });

            $("#nual-close").on("click", () => {
                $("#nual-panel").prop("hidden", true);
                $("#nual-launcher").trigger("focus");
            });

            $("#nual-send").on("click", () => {
                this.send_message();
            });

            $("#nual-input").on("keydown", (e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    this.send_message();
                }
            });

            $(".nual-suggestion").on("click", (e) => {
                $("#nual-input").val($(e.currentTarget).text().trim());
                this.send_message();
            });
        }

        add_message(message, role) {
            const bubble = $("<div>")
                .addClass("nual-message")
                .addClass(role)
                .text(message);

            $("#nual-messages").append(bubble);

            this.scroll_bottom();

            return bubble;
        }

        scroll_bottom() {
            const messages = $("#nual-messages")[0];
            messages.scrollTop = messages.scrollHeight;
        }

        async send_message() {
            if (this.loading) return;

            const input = $("#nual-input");
            const message = input.val().trim();

            if (!message) return;

            this.loading = true;

            $(".nual-suggestions").remove();

            this.add_message(message, "user");

            input.val("");

            $("#nual-send").prop("disabled", true);

            const loader = this.add_message(
                "Nual is thinking...",
                "assistant"
            );

            loader.addClass("nual-loading");

            const started = Date.now();

            const timer = setInterval(() => {
                const seconds = Math.floor(
                    (Date.now() - started) / 1000
                );

                loader.text(`Nual is thinking... ${seconds}s`);
            }, 1000);

            try {
                const result = await frappe.call({
                    method: "texora.ai.nual.customer_chat.chat",
                    type: "POST",
                    args: {
                        message: message
                    },
                    freeze: false
                });

                const response = result.message?.response;

                loader.remove();

                this.add_message(
                    response || "Sorry, I couldn't generate a response.",
                    "assistant"
                );

            } catch (error) {
                loader.remove();

                this.add_message(
                    "Sorry, Nual is temporarily unavailable. Please try again.",
                    "assistant"
                );

            } finally {
                clearInterval(timer);

                this.loading = false;

                $("#nual-send").prop("disabled", false);

                this.scroll_bottom();
            }
        }
    }

    new NualPortal();

        console.log("[Nual] Initialization completed");

    }

    function wait_for_session(attempt = 0) {

        const user = window.frappe?.session?.user;

        if (
            document.body &&
            user &&
            user !== "Guest" &&
            typeof window.$ === "function"
        ) {

            initialize_nual();
            return;

        }

        if (attempt < 100) {

            setTimeout(() => {
                wait_for_session(attempt + 1);
            }, 100);

        } else {

            console.warn(
                "[Nual] Session initialization timed out"
            );

        }
    }

    if (document.readyState === "loading") {

        document.addEventListener(
            "DOMContentLoaded",
            () => wait_for_session(),
            { once: true }
        );

    } else {

        wait_for_session();

    }

})();
