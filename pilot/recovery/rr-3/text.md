Four agents work on one laptop and share three hosts. At the start every agent is idle and every host is free.

1. **Ruby agent takes two of the three hosts.** Ruby agent sends Lock to delta and mesa. Ruby agent is running Two tasks. The hosts delta and mesa are running, each held by Ruby agent.
2. **Kotlin agent takes the remaining host.** Kotlin agent sends Lock to fjord. Kotlin agent is running and fjord is running, held by Kotlin agent.
3. **Swift agent finds fjord taken and waits on the laptop.** Swift agent tries fjord and is refused with Locked. Swift agent waits on the laptop with a Retry pending.
4. **One run ends without a pass.** The host fjord sends Timed out to Kotlin agent. Kotlin agent ends as failed with No result, and fjord is free.
5. **Swift agent retries and gets fjord.** Swift agent sends Lock to fjord. Swift agent is running and fjord is running, held by Swift agent.
6. **Two results return to Ruby agent.** Both delta and mesa send Passed to Ruby agent. Ruby agent is done with 2 passed, and delta and mesa are free.
7. **Rust agent finds fjord taken and gets delta.** Rust agent tries fjord and is refused with Locked. It then sends Lock to delta. Rust agent is running and delta is running, held by Rust agent.
