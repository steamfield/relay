A lead hands work to three workers through one daemon. At the start everyone is idle.

1. **Search lead starts three tasks through Foreman.** Search lead sends Start to Foreman daemon. Foreman daemon is running Three tasks and Search lead is Supervising.
2. **Foreman dispatches three independent tasks.** Foreman daemon sends Task to index-build, filter-panel and ranking-rules. All three are running: index-build has Build index, filter-panel has Draw filters and ranking-rules has Tune ranking.
3. **One worker reports its work while the other two continue.** The worker ranking-rules sends Ready to Foreman daemon. Now ranking-rules Needs a review and waits, and Foreman daemon shows Review held. Foreman daemon then sends Review to Search lead, whose status becomes Read changes. The other two workers keep running.
4. **Search lead approves and Foreman passes the approval on.** Search lead sends Approve to Foreman daemon. Search lead is Supervising again and Foreman daemon shows Approval received. Foreman daemon then sends Merge to ranking-rules. The worker ranking-rules is done and Merged, and Foreman daemon is running Two tasks.
