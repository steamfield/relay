Four agents work on one laptop and share three hosts. At the start every agent is idle and every host is free.

1. **Video agent takes two of the three hosts.** Video agent sends Lock to kestrel and heron. Video agent is running Two tasks. The hosts kestrel and heron are running, each held by Video agent.
2. **Mail agent takes the remaining host.** Mail agent sends Lock to wren. Mail agent is running and wren is running, held by Mail agent.
3. **Maps agent finds no free host and waits on the laptop.** Maps agent tries wren and is refused with Locked. It then tries heron and is refused with Locked again. Maps agent waits on the laptop with a Retry pending.
4. **Both tasks end and two hosts release their locks.** Video agent is Collecting results. The hosts kestrel and heron are free.
5. **Two results return to Video agent.** Both kestrel and heron send Passed to Video agent. Video agent is done with 2 passed.
6. **Maps agent retries and gets heron.** Maps agent sends Lock to heron. Maps agent is running and heron is running, held by Maps agent.
7. **Photo agent finds heron taken and gets kestrel.** Photo agent tries heron and is refused with Locked. It then sends Lock to kestrel. Photo agent is running and kestrel is running, held by Photo agent.
