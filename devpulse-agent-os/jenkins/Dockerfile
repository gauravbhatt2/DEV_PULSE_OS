FROM jenkins/jenkins:lts

# Skip setup wizard
ENV JAVA_OPTS="-Djenkins.install.runSetupWizard=false"
ENV CASC_JENKINS_CONFIG="/var/jenkins_home/casc.yaml"

# Install plugins
COPY plugins.txt /usr/share/jenkins/ref/plugins.txt
RUN jenkins-plugin-cli --verbose --plugin-file /usr/share/jenkins/ref/plugins.txt

# Copy config-as-code
COPY casc.yaml /var/jenkins_home/casc.yaml

# Copy pre-built job definitions
COPY jobs/ /usr/share/jenkins/ref/jobs/

# Copy init script to trigger builds on first boot
COPY init.groovy.d/ /usr/share/jenkins/ref/init.groovy.d/
