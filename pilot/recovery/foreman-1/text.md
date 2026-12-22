A lead hands work to three workers through one daemon. At the start everyone is idle.

1. **Release lead starts three tasks through Foreman.** Release lead sends Start to Foreman daemon. Foreman daemon is running Three tasks and Release lead is Supervising.
2. **Foreman dispatches three independent tasks.** Foreman daemon sends Task to user-guide, api-schema and load-tests. All three are running: user-guide has Write guide, api-schema has Update schema and load-tests has Measure load.
3. **One worker asks a question while the other two continue.** The worker user-guide sends Ask to Foreman daemon. Now user-guide Needs an answer and waits, and Foreman daemon shows Question held. Foreman daemon then sends Question to Release lead, whose status becomes Review question. The other two workers keep running.
4. **Release lead answers and Foreman passes the answer on.** Release lead sends Skip it to Foreman daemon. Release lead is Supervising again and Foreman daemon shows Answer received. Foreman daemon then sends Stop to user-guide. The worker user-guide is done and Skipped, and Foreman daemon is running Two tasks.
