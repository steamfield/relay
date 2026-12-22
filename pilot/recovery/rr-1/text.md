Four agents work on one laptop and share three hosts. At the start every agent is idle and every host is free.

1. **Cart agent takes all three hosts.** Cart agent sends Lock to oak, birch and cedar. Cart agent is now running Three tasks. The hosts oak, birch and cedar are running, each held by Cart agent.
2. **Docs and Login agents wait on the laptop while the locks are held.** The run on birch is done, but birch is still held by Cart agent. Docs agent and Login agent both wait on the laptop with a Retry pending.
3. **The last task ends and all three hosts release their locks.** Cart agent is Collecting results. The hosts oak, birch and cedar are all free.
4. **Three results return to Cart agent.** Both oak and birch send Passed to Cart agent, and cedar sends Failed to Cart agent. Cart agent ends as failed with 1 of 3 failed.
5. **Login agent retries first and gets cedar.** Login agent sends Lock to cedar. Login agent is running and cedar is running, held by Login agent.
6. **One waiting agent is turned away once and then gets a host.** Docs agent tries cedar and is refused with Locked. It then sends Lock to oak. Docs agent is running and oak is running, held by Docs agent.
7. **Search agent takes the last free host without waiting.** Search agent sends Lock to birch. Search agent is running and birch is running, held by Search agent.
