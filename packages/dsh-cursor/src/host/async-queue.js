export class AsyncQueue {
    #items = [];
    #waiter;
    push(item) {
        const waiter = this.#waiter;
        if (waiter) {
            this.#waiter = undefined;
            waiter(item);
        }
        else {
            this.#items.push(item);
        }
    }
    next(options = {}) {
        if (this.#items.length > 0)
            return Promise.resolve({ kind: "value", value: this.#items.shift() });
        if (options.signal?.aborted)
            return Promise.resolve({ kind: "aborted" });
        return new Promise((resolve) => {
            let timer;
            const finish = (result) => {
                if (timer)
                    clearTimeout(timer);
                options.signal?.removeEventListener("abort", onAbort);
                this.#waiter = undefined;
                resolve(result);
            };
            const onAbort = () => finish({ kind: "aborted" });
            this.#waiter = (value) => finish({ kind: "value", value });
            if (options.timeoutMs !== undefined)
                timer = setTimeout(() => finish({ kind: "timeout" }), options.timeoutMs);
            options.signal?.addEventListener("abort", onAbort, { once: true });
        });
    }
}
