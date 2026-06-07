import jenkins.model.*
import hudson.model.*

// Wait for Jenkins to be fully ready
Thread.start {
    sleep(30000)  // 30 seconds
    def jenkins = Jenkins.instance
    
    ['backend-build', 'frontend-deploy', 'integration-tests'].each { jobName ->
        def job = jenkins.getItem(jobName)
        if (job) {
            // Trigger 3-4 builds per job
            (1..4).each {
                job.scheduleBuild2(0)
                sleep(8000)  // wait between builds
            }
        }
    }
}
